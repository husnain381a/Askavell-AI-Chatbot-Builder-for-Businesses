-- Registration is created atomically with the Supabase Auth user.
create table private.registration_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  business_id uuid unique not null references public.businesses(id) on delete cascade
);
alter table private.registration_accounts enable row level security;
revoke all on private.registration_accounts from public, anon, authenticated;

alter table public.businesses add column platform_owner_id uuid unique references auth.users(id) on delete restrict;

create function private.register_business_on_auth()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  form jsonb := new.raw_app_meta_data->'rag_business_registration';
  tenant_id uuid;
begin
  if form is null then return new; end if;
  if new.email is null or jsonb_typeof(form) <> 'object' then
    raise exception 'invalid_registration';
  end if;
  insert into public.businesses(name,website,contact,industry,description)
  values(form->>'name',nullif(form->>'website',''),form->>'contact',form->>'industry',form->>'description')
  returning id into tenant_id;
  insert into public.memberships(business_id,user_id,role,email)
  values(tenant_id,new.id,'owner',lower(new.email));
  insert into private.registration_accounts(user_id,business_id) values(new.id,tenant_id);
  insert into public.audit(business_id,actor,action) values(tenant_id,new.id,'business.apply');
  return new;
end $$;

revoke all on function private.register_business_on_auth() from public,anon,authenticated;
create trigger rag_business_registration after insert on auth.users
for each row execute function private.register_business_on_auth();

create function public.rag_login_access(p_actor uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from auth.users where id=p_actor and email_confirmed_at is not null)
    and (
      exists(select 1 from private.platform_admins where user_id=p_actor)
      or exists(
        select 1 from public.memberships m join public.businesses b on b.id=m.business_id
        where m.user_id=p_actor and b.status='approved' and b.platform_owner_id is null
      )
    )
$$;

create function public.rag_review_contact(p_actor uuid,p_business uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select 1 from private.platform_admins where user_id=p_actor) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  return (
    select jsonb_build_object('email',u.email,'accountId',r.user_id,'needsActivation',
      r.user_id is not null and u.email_confirmed_at is null and b.status='pending')
    from public.businesses b
    join public.memberships m on m.business_id=b.id and m.role='owner'
    join auth.users u on u.id=m.user_id
    left join private.registration_accounts r on r.business_id=b.id and r.user_id=u.id
    where b.id=p_business and b.platform_owner_id is null
    order by (r.user_id is not null) desc,m.created_at,m.user_id
    limit 1
  );
end $$;

create function public.rag_business_recovery(p_email text)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(
    select 1 from auth.users u
    where lower(u.email)=lower(p_email) and public.rag_login_access(u.id)
      and not exists(select 1 from private.platform_admins where user_id=u.id)
  )
$$;

create function private.require_platform_membership()
returns trigger language plpgsql set search_path='' security definer as $$
declare owner_id uuid;
begin
  select platform_owner_id into owner_id from public.businesses where id=new.business_id;
  if owner_id is not null and (
    tg_table_schema='private' or
    (to_jsonb(new)->>'user_id')::uuid is distinct from owner_id or
    new.role<>'owner' or
    not exists(select 1 from private.platform_admins where user_id=owner_id)
  ) then
    raise exception 'platform_workspace_private' using errcode='42501';
  end if;
  return new;
end $$;

revoke all on function private.require_platform_membership() from public,anon,authenticated;
create trigger rag_platform_membership before insert or update on public.memberships
for each row execute function private.require_platform_membership();
create trigger rag_platform_invitation before insert or update on private.invitations
for each row execute function private.require_platform_membership();

create function public.rag_create_admin_workspace(p_actor uuid,p_draft jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare tenant_id uuid; bot_id uuid; account_email text;
begin
  if not exists(select 1 from private.platform_admins where user_id=p_actor) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  select lower(email) into account_email from auth.users where id=p_actor and email_confirmed_at is not null;
  if account_email is null then raise exception 'forbidden' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_actor::text,874299));
  select id into tenant_id from public.businesses where platform_owner_id=p_actor;
  if tenant_id is null then
    insert into public.businesses(name,contact,industry,description,status,platform_owner_id)
    values('Platform bot workspace','Platform administration','Internal',
      'Private workspace for platform-owned bot credentials and knowledge.','approved',p_actor)
    returning id into tenant_id;
    insert into public.memberships(business_id,user_id,role,email)
    values(tenant_id,p_actor,'owner',account_email);
    insert into public.bots(business_id,name,draft) values(tenant_id,p_draft->>'name',p_draft)
    returning id into bot_id;
    insert into public.audit(business_id,actor,action) values(tenant_id,p_actor,'platform.workspace.create');
  else
    select id into bot_id from public.bots where business_id=tenant_id order by created_at,id limit 1;
  end if;
  return jsonb_build_object('businessId',tenant_id,'botId',bot_id);
end $$;

revoke all on function public.rag_login_access(uuid),public.rag_review_contact(uuid,uuid),
  public.rag_business_recovery(text),public.rag_create_admin_workspace(uuid,jsonb)
  from public,anon,authenticated;
grant execute on function public.rag_login_access(uuid),public.rag_review_contact(uuid,uuid),
  public.rag_business_recovery(text),public.rag_create_admin_workspace(uuid,jsonb)
  to service_role;

create or replace function public.rag_admin(p_actor uuid,p_action text,p_business uuid default null,p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b public.businesses; next_status public.business_status;
begin
  if not exists(select 1 from private.platform_admins where user_id=p_actor) then raise exception 'forbidden' using errcode='42501'; end if;
  if p_action='list' then
    return coalesce((select jsonb_agg(to_jsonb(q)) from (
      select id,name,website,contact,industry,description,status,applicant_note,created_at from public.businesses
      where platform_owner_id is null and (p_data->>'status' is null or status::text=p_data->>'status') order by created_at desc limit 100
    ) q),'[]');
  end if;
  select * into b from public.businesses where id=p_business for update;
  if not found or b.platform_owner_id is not null then raise exception 'business_unavailable'; end if;
  if p_action='history' then
    return coalesce((select jsonb_agg(to_jsonb(q)) from (
      select actor,action,detail,created_at from public.audit where business_id=b.id and action='business.review' order by created_at desc limit 20
    ) q),'[]');
  end if;
  next_status := case
    when p_action='approve' and b.status='pending' then 'approved'::public.business_status
    when p_action='reject' and b.status='pending' then 'rejected'::public.business_status
    when p_action='suspend' and b.status='approved' then 'suspended'::public.business_status
    when p_action='reinstate' and b.status='suspended' then 'approved'::public.business_status
  end;
  if next_status is null then raise exception 'invalid_transition'; end if;
  if p_action='approve' and exists(
    select 1 from private.registration_accounts a join auth.users u on u.id=a.user_id
    where a.business_id=b.id and u.email_confirmed_at is null
  ) then raise exception 'account_activation_required'; end if;
  update public.businesses set status=next_status, applicant_note=p_data->>'note',
    epoch=epoch+case when next_status='suspended' then 1 else 0 end where id=b.id;
  if next_status='suspended' then
    update public.bots set live_enabled=false,integration_epoch=integration_epoch+1 where business_id=b.id;
    update private.api_keys set revoked_at=now() where business_id=b.id and revoked_at is null;
    update public.jobs set state='cancelled',error_code='approval_required',lease=null,lease_until=null,updated_at=now()
      where business_id=b.id and state in ('queued','running');
    update public.sources set due_at=null where business_id=b.id;
    delete from private.sessions where business_id=b.id;
  end if;
  insert into public.audit(business_id,actor,action,detail)
    values(b.id,p_actor,'business.review',jsonb_build_object('from',b.status,'to',next_status,'note',p_data->>'note','internalReason',p_data->>'reason'));
  return jsonb_build_object('status',next_status);
end $$;

-- The membership predicates are only used inside stored RLS policies.
alter function public.rag_member(uuid) set schema private;
alter function public.rag_approved_member(uuid) set schema private;
create or replace function private.rag_approved_member(p_business uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select private.rag_member(p_business) is not null and
    exists(select 1 from public.businesses where id=p_business and status='approved')
$$;
create policy no_direct_source_access on public.sources as restrictive
for all to anon,authenticated using (false) with check (false);

-- The hosted project's default event trigger helper is not a Data API entry point.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null and exists(
    select 1 from pg_proc where oid=to_regprocedure('public.rls_auto_enable()') and prorettype='event_trigger'::regtype
  ) then
    execute 'revoke execute on function public.rls_auto_enable() from public,anon,authenticated';
  end if;
end $$;

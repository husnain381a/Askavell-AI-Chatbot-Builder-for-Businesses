-- Supabase Auth may attach trusted app metadata after initially inserting the user.
create or replace function private.register_business_on_auth()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  form jsonb := new.raw_app_meta_data->'rag_business_registration';
  tenant_id uuid;
begin
  if form is null or exists(select 1 from private.registration_accounts where user_id=new.id) then
    return new;
  end if;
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

create trigger rag_business_registration_metadata
after update of raw_app_meta_data on auth.users
for each row when (new.raw_app_meta_data ? 'rag_business_registration')
execute function private.register_business_on_auth();

-- Recover applications whose existing Auth records already carry trusted registration data.
update auth.users u set raw_app_meta_data=u.raw_app_meta_data
where u.raw_app_meta_data ? 'rag_business_registration'
  and not exists(select 1 from private.registration_accounts a where a.user_id=u.id);

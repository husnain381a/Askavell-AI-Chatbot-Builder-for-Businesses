create function public.rag_summary(p_actor uuid,p_business uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from public.businesses b join public.memberships m on m.business_id=b.id
    where b.id=p_business and b.status='approved' and m.user_id=p_actor) then raise exception 'forbidden' using errcode='42501'; end if;
  return (
    with per_bot as (
      select bot_id,count(*) requests,count(*) filter(where outcome='answered') answered,
        count(*) filter(where outcome='fallback') fallback,count(*) filter(where outcome='error') errors
      from public.usage where business_id=p_business and created_at>=now()-interval '7 days' group by bot_id
    )
    select jsonb_build_object('requests',coalesce(sum(requests),0),'answered',coalesce(sum(answered),0),
      'fallback',coalesce(sum(fallback),0),'errors',coalesce(sum(errors),0),
      'byBot',coalesce(jsonb_object_agg(bot_id,jsonb_build_object('requests',requests,'answered',answered,'fallback',fallback,'errors',errors)),'{}'))
      from per_bot
  );
end $$;
create function public.rag_worker_status() returns jsonb
language sql security definer set search_path='' as $$
  select jsonb_build_object('workers',(select count(*) from private.worker_health where seen_at>now()-interval '2 minutes'),
    'queued',(select count(*) from public.jobs where state='queued'),
    'running',(select count(*) from public.jobs where state='running'),
    'failed24h',(select count(*) from public.jobs where state='failed' and updated_at>=now()-interval '1 day'))
$$;
revoke all on function public.rag_summary(uuid,uuid),public.rag_worker_status() from public,anon,authenticated;
grant execute on function public.rag_summary(uuid,uuid),public.rag_worker_status() to service_role;
create function public.rag_is_admin(p_actor uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from private.platform_admins where user_id=p_actor)
$$;
revoke all on function public.rag_is_admin(uuid) from public,anon,authenticated;
grant execute on function public.rag_is_admin(uuid) to service_role;

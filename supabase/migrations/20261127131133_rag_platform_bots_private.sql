-- Provider connections in platform workspaces can be used only by their admin's playground.
create function private.require_customer_integration()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if (tg_table_schema='private' or coalesce((to_jsonb(new)->>'live_enabled')::boolean,false))
    and exists(select 1 from public.businesses where id=new.business_id and platform_owner_id is not null)
  then raise exception 'platform_workspace_private' using errcode='42501'; end if;
  return new;
end $$;
revoke all on function private.require_customer_integration() from public,anon,authenticated;
create trigger rag_customer_publication before insert or update of live_enabled on public.bots
for each row execute function private.require_customer_integration();
create trigger rag_customer_api_key before insert or update on private.api_keys
for each row execute function private.require_customer_integration();

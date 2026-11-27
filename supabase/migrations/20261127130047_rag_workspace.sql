create function private.require_role(p_actor uuid,p_business uuid,p_roles public.team_role[],p_approved boolean default true)
returns public.businesses language plpgsql security definer set search_path = '' as $$
declare b public.businesses;
begin
  select * into b from public.businesses where id=p_business for update;
  if not found or not exists(select 1 from public.memberships m where m.business_id=p_business and m.user_id=p_actor and m.role=any(p_roles)) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if p_approved and b.status<>'approved' then raise exception 'approval_required' using errcode='42501'; end if;
  return b;
end $$;

create function private.enqueue(p_business uuid,p_source uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s public.sources; c public.connections; b public.businesses; jid uuid;
begin
  select * into b from public.businesses where id=p_business for update;
  if b.status is distinct from 'approved' then raise exception 'approval_required'; end if;
  select * into s from public.sources where business_id=p_business and id=p_source and state='active' for update;
  if not found then raise exception 'source_unavailable'; end if;
  select * into c from public.connections where business_id=p_business and id=s.connection_id and state='verified';
  if not found then raise exception 'connection_unavailable'; end if;
  if exists(select 1 from public.jobs where source_id=s.id and revision=s.revision and state in ('queued','running')) then
    raise exception 'already_indexing';
  end if;
  update public.sources set revision=revision+1, due_at=case when refresh_hours is not null then now()+make_interval(hours=>refresh_hours) end
    where id=s.id returning * into s;
  insert into public.jobs(business_id,source_id,revision,epoch,connection_id,connection_generation)
    values(p_business,s.id,s.revision,b.epoch,c.id,c.generation) returning id into jid;
  perform pgmq.send('rag_ingest',jsonb_build_object('job',jid));
  return jid;
end $$;

create function private.publish(p_business uuid,p_bot uuid,p_actor uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t public.bots; g public.connections; e public.connections; rid uuid; v integer;
begin
  if not exists(select 1 from public.businesses where id=p_business and status='approved') then raise exception 'approval_required'; end if;
  select * into t from public.bots where business_id=p_business and id=p_bot for update;
  if not found then raise exception 'bot_unavailable'; end if;
  if cardinality(t.origins)=0 then raise exception 'origin_required'; end if;
  select * into g from public.connections where business_id=p_business and id=(t.draft->>'generationId')::uuid and state='verified' and (profile like 'gen:%');
  select * into e from public.connections where business_id=p_business and id=(t.draft->>'embeddingId')::uuid and state='verified' and (profile like 'embed:%');
  if g.id is null or e.id is null then raise exception 'models_required'; end if;
  if not exists(select 1 from public.bot_sources a join public.sources s on (s.business_id,s.id)=(a.business_id,a.source_id)
    join public.source_versions x on x.id=s.ready_id where a.bot_id=t.id and s.state='active' and s.exposure='visitor' and x.profile=e.profile)
    then raise exception 'ready_visitor_source_required'; end if;
  if exists(select 1 from public.bot_sources a join public.sources s on (s.business_id,s.id)=(a.business_id,a.source_id)
    left join public.source_versions x on x.id=s.ready_id where a.bot_id=t.id and s.state='active' and x.profile is distinct from e.profile)
    then raise exception 'assigned_source_requires_index'; end if;
  select coalesce(max(version),0)+1 into v from public.releases where bot_id=t.id;
  insert into public.releases(business_id,bot_id,version,config,generation_id,embedding_id,profile)
    values(p_business,t.id,v,t.draft,g.id,e.id,e.profile) returning id into rid;
  insert into private.release_sources
    select p_business,t.id,rid,s.id,s.ready_id,s.exposure='visitor'
    from public.bot_sources a join public.sources s on (s.business_id,s.id)=(a.business_id,a.source_id)
    join public.source_versions x on x.id=s.ready_id
    where a.bot_id=t.id and s.state='active' and x.profile=e.profile;
  update public.bots set active_release=rid,live_enabled=true,integration_epoch=integration_epoch+1 where id=t.id;
  insert into public.audit(business_id,actor,action,detail) values(p_business,p_actor,'release.publish',jsonb_build_object('bot',t.id,'version',v));
  return rid;
end $$;

create function public.rag_admin(p_actor uuid,p_action text,p_business uuid default null,p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b public.businesses; next_status public.business_status;
begin
  if not exists(select 1 from private.platform_admins where user_id=p_actor) then raise exception 'forbidden' using errcode='42501'; end if;
  if p_action='list' then
    return coalesce((select jsonb_agg(to_jsonb(q)) from (
      select id,name,website,contact,industry,description,status,applicant_note,created_at from public.businesses
      where p_data->>'status' is null or status::text=p_data->>'status' order by created_at desc limit 100
    ) q),'[]');
  end if;
  select * into b from public.businesses where id=p_business for update;
  if not found then raise exception 'business_unavailable'; end if;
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

create function public.rag_bootstrap_admin(p_email text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid;
begin
  select id into uid from auth.users where lower(email)=lower(p_email) and email_confirmed_at is not null;
  if uid is null then raise exception 'verified_user_required'; end if;
  insert into private.platform_admins values(uid) on conflict do nothing;
  return uid;
end $$;

create function public.rag_workspace(p_actor uuid,p_business uuid,p_action text,p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare b public.businesses; t public.bots; s public.sources; r public.releases; c public.connections;
  target uuid; token_row private.invitations; result jsonb; new_role public.team_role; target_role public.team_role;
  email_address text; actor_role public.team_role;
begin
  select lower(email) into email_address from auth.users where id=p_actor and email_confirmed_at is not null;
  if email_address is null then raise exception 'verified_user_required' using errcode='42501'; end if;
  if p_action='apply' then
    insert into public.businesses(name,website,contact,industry,description)
      values(p_data->>'name',nullif(p_data->>'website',''),p_data->>'contact',p_data->>'industry',p_data->>'description') returning * into b;
    insert into public.memberships values(b.id,p_actor,'owner',email_address,now());
    insert into public.audit(business_id,actor,action) values(b.id,p_actor,'business.apply');
    return jsonb_build_object('id',b.id);
  elsif p_action='accept' then
    select * into token_row from private.invitations where digest=p_data->>'digest';
    if not found then raise exception 'invitation_unavailable'; end if;
    select * into b from public.businesses where id=token_row.business_id for update;
    delete from private.invitations where digest=p_data->>'digest' and email=email_address and expires_at>now() returning * into token_row;
    if not found or b.status<>'approved' then raise exception 'invitation_unavailable'; end if;
    insert into public.memberships values(b.id,p_actor,token_row.role,email_address,now()) on conflict do nothing;
    insert into public.audit(business_id,actor,action) values(b.id,p_actor,'team.accept');
    return jsonb_build_object('id',b.id);
  elsif p_action='delete_account' then
    perform 1 from public.businesses where id in(select business_id from public.memberships where user_id=p_actor) order by id for update;
    if exists(select 1 from public.memberships m where m.user_id=p_actor and m.role='owner' and
      not exists(select 1 from public.memberships other where other.business_id=m.business_id and other.user_id<>p_actor and other.role='owner'))
      then raise exception 'last_owner'; end if;
    insert into public.audit(business_id,actor,action) select business_id,p_actor,'account.delete' from public.memberships where user_id=p_actor;
    delete from private.sessions where caller like 'user:'||p_actor::text||':%';
    delete from auth.users where id=p_actor;
    return '{}'::jsonb;
  end if;
  if p_action='application_update' then
    b := private.require_role(p_actor,p_business,array['owner']::public.team_role[],false);
    if b.status not in ('pending','rejected') then raise exception 'invalid_transition'; end if;
    update public.businesses set name=p_data->>'name',website=nullif(p_data->>'website',''),contact=p_data->>'contact',
      industry=p_data->>'industry',description=p_data->>'description',status='pending',applicant_note=null where id=b.id;
    insert into public.audit(business_id,actor,action) values(b.id,p_actor,'business.resubmit');
    return jsonb_build_object('id',b.id);
  end if;
  b := private.require_role(p_actor,p_business,
    case
      when p_action in ('authorize_knowledge','sitemap_import','source_create','source_upload_confirm','source_refresh','source_edit','source_preview','bot_create','bot_duplicate','bot_save','bot_refresh')
        then array['owner','admin','editor']::public.team_role[]
      else array['owner','admin']::public.team_role[]
    end);
  select role into actor_role from public.memberships where business_id=b.id and user_id=p_actor;
  target := nullif(p_data->>'id','')::uuid;
  if p_action like 'source_%' and p_action<>'source_create' then
    select * into s from public.sources where business_id=b.id and id=target and state<>'deleted' for update;
    if not found then raise exception 'source_unavailable'; end if;
  end if;
  if p_action in ('bot_save','bot_duplicate','integration_save','publish','unpublish','rollback','key_create','key_list','key_revoke','key_rotate','bot_refresh') then
    select * into t from public.bots where business_id=b.id and id=target for update;
    if not found then raise exception 'bot_unavailable'; end if;
  end if;

  case p_action
    when 'authorize_provider' then return '{}'::jsonb;
    when 'authorize_knowledge' then return '{}'::jsonb;
    when 'sitemap_import' then
      if (select count(*) from public.sources where business_id=b.id and state<>'deleted')+jsonb_array_length(p_data->'selected')>100
        then raise exception 'source_quota'; end if;
      if not exists(select 1 from public.connections where business_id=b.id and id=(p_data->>'connectionId')::uuid and state='verified' and profile like 'embed:%')
        then raise exception 'connection_unavailable'; end if;
      for email_address in select value from jsonb_array_elements_text(p_data->'selected') loop
        insert into public.sources(business_id,kind,title,url,connection_id)
          values(b.id,'url',left(email_address,150),email_address,(p_data->>'connectionId')::uuid) returning id into target;
        perform private.enqueue(b.id,target);
      end loop;
      result := jsonb_build_object('count',jsonb_array_length(p_data->'selected'));
    when 'connection_save' then
      if target is null then
        insert into public.connections(id,business_id,profile,label,masked)
          values((p_data->>'newId')::uuid,b.id,p_data->>'profile',p_data->>'label',p_data->>'masked') returning * into c;
      else
        update public.connections set generation=generation+1,state='verified',tested_at=now(),masked=p_data->>'masked',label=p_data->>'label'
          where business_id=b.id and id=target and profile=p_data->>'profile' returning * into c;
      end if;
      if c.id is null then raise exception 'connection_unavailable'; end if;
      insert into private.provider_secrets values(b.id,c.id,p_data->'payload')
        on conflict(business_id,connection_id) do update set payload=excluded.payload;
      result := jsonb_build_object('id',c.id);
    when 'connection_revoke' then
      update public.connections set state='revoked',generation=generation+1 where business_id=b.id and id=target and state='verified';
      if not found then raise exception 'connection_unavailable'; end if;
      delete from private.provider_secrets where business_id=b.id and connection_id=target;
      update public.bots bt set live_enabled=false,integration_epoch=bt.integration_epoch+1
        from public.releases rel where bt.business_id=b.id and rel.id=bt.active_release and target in (rel.generation_id,rel.embedding_id);
      update public.jobs set state='cancelled',error_code='connection_unavailable',lease=null,lease_until=null,updated_at=now()
        where business_id=b.id and connection_id=target and state in ('queued','running');
      update public.sources set due_at=null where business_id=b.id and connection_id=target;
    when 'source_create' then
      if (select count(*) from public.sources where business_id=b.id and state in ('uploading','active','archived'))>=100
        then raise exception 'source_quota'; end if;
      if not exists(select 1 from public.connections where business_id=b.id and id=(p_data->>'connectionId')::uuid and state='verified' and profile like 'embed:%')
        then raise exception 'connection_unavailable'; end if;
      target := gen_random_uuid();
      insert into public.sources(id,business_id,kind,title,url,body,object_path,connection_id,state,refresh_hours)
        values(target,b.id,p_data->>'kind',p_data->>'title',p_data->>'url',p_data->>'body',
          case when p_data->>'kind' in ('pdf','docx','txt','md','csv') then b.id::text||'/'||target::text||'/original' end,
          (p_data->>'connectionId')::uuid,
          case when p_data->>'kind' in ('pdf','docx','txt','md','csv') then 'uploading' else 'active' end,
          (p_data->>'refreshHours')::integer) returning * into s;
      if s.state='active' then perform private.enqueue(b.id,s.id); end if;
      result := jsonb_build_object('id',s.id,'path',s.object_path);
    when 'source_upload_confirm' then
      if s.state='active' and s.object_path is not null then
        return (select jsonb_build_object('id',id) from public.jobs where source_id=s.id and business_id=b.id order by revision desc limit 1);
      end if;
      if s.state<>'uploading' or not exists(select 1 from storage.objects where bucket_id='rag-sources' and name=s.object_path) then raise exception 'upload_missing'; end if;
      update public.sources set state='active' where id=s.id;
      result := jsonb_build_object('id',private.enqueue(b.id,s.id));
    when 'source_refresh' then
      if p_data->>'connectionId' is not null then
        if not exists(select 1 from public.connections where business_id=b.id and id=(p_data->>'connectionId')::uuid and state='verified' and profile like 'embed:%')
          then raise exception 'connection_unavailable'; end if;
        update public.sources set connection_id=(p_data->>'connectionId')::uuid where id=s.id;
      end if;
      result := jsonb_build_object('id',private.enqueue(b.id,s.id));
    when 'source_edit' then
      if p_data->>'exposure'='visitor' and actor_role='editor' and s.exposure<>'visitor' then raise exception 'forbidden' using errcode='42501'; end if;
      update public.sources set title=p_data->>'title',exposure=p_data->>'exposure',refresh_hours=(p_data->>'refreshHours')::integer,
        due_at=case when (p_data->>'refreshHours')::integer is not null and state='active' then now()+make_interval(hours=>(p_data->>'refreshHours')::integer) end
        where id=s.id;
      if p_data->>'exposure'='internal' then
        update private.release_sources set visitor=false where business_id=b.id and source_id=s.id;
        delete from private.sessions where business_id=b.id;
      end if;
    when 'source_preview' then
      return jsonb_build_object('body',left(s.body,6000),'chunks',coalesce((select jsonb_agg(q) from
        (select body,page,heading from private.chunks where business_id=b.id and version_id=s.ready_id order by ordinal limit 12) q),'[]'));
    when 'source_archive','source_delete' then
      update public.sources set state=case when p_action='source_delete' then 'deleted' else 'archived' end,
        revision=revision+1,due_at=null, ready_id=case when p_action='source_delete' then null else ready_id end,
        body=case when p_action='source_delete' then null else body end,
        url=case when p_action='source_delete' then null else url end,
        object_path=case when p_action='source_delete' then null else object_path end where id=s.id;
      update public.jobs set state='cancelled',lease=null,lease_until=null,error_code='source_unavailable',updated_at=now()
        where source_id=s.id and state in ('queued','running');
      delete from private.release_sources where business_id=b.id and source_id=s.id;
      delete from private.sessions where business_id=b.id;
      if p_action='source_delete' then
        delete from public.bot_sources where source_id=s.id;
        delete from public.source_versions where business_id=b.id and source_id=s.id;
        if s.object_path is not null then
          insert into private.object_purge values(s.object_path,now()+interval '2 hours 5 minutes') on conflict do nothing;
        end if;
      end if;
    when 'bot_create','bot_duplicate' then
      if (select count(*) from public.bots where business_id=b.id)>=25 then raise exception 'bot_quota'; end if;
      insert into public.bots(business_id,name,draft)
        values(b.id,p_data->>'name',case when p_action='bot_duplicate' then jsonb_set(t.draft,'{name}',p_data->'name') else p_data->'config' end)
        returning id into target;
      if p_action='bot_duplicate' then
        insert into public.bot_sources select b.id,target,a.source_id from public.bot_sources a where a.bot_id=t.id;
      end if;
      result := jsonb_build_object('id',target);
    when 'bot_save' then
      if exists(select 1 from jsonb_array_elements_text(p_data->'sourceIds') a(id)
        where not exists(select 1 from public.sources where id=a.id::uuid and business_id=b.id and state='active'))
        then raise exception 'source_unavailable'; end if;
      if (p_data->'config'->>'generationId' is not null and not exists(select 1 from public.connections where business_id=b.id and id=(p_data->'config'->>'generationId')::uuid and state='verified' and profile like 'gen:%'))
        or (p_data->'config'->>'embeddingId' is not null and not exists(select 1 from public.connections where business_id=b.id and id=(p_data->'config'->>'embeddingId')::uuid and state='verified' and profile like 'embed:%'))
        then raise exception 'models_required'; end if;
      update public.bots set name=p_data->'config'->>'name',draft=p_data->'config' where id=t.id;
      delete from public.bot_sources where bot_id=t.id;
      insert into public.bot_sources select b.id,t.id,a.id::uuid from jsonb_array_elements_text(p_data->'sourceIds') a(id) on conflict do nothing;
    when 'bot_refresh' then
      for target in select src.id from public.bot_sources a join public.sources src on src.id=a.source_id
        where a.bot_id=t.id and src.state='active' and not exists(select 1 from public.jobs j where j.source_id=src.id and j.state in ('queued','running'))
      loop perform private.enqueue(b.id,target); end loop;
    when 'integration_save' then
      update public.bots set origins=array(select jsonb_array_elements_text(p_data->'origins')),
        scheduled_publish=(p_data->>'scheduledPublish')::boolean,integration_epoch=integration_epoch+1,
        live_enabled=live_enabled and jsonb_array_length(p_data->'origins')>0 where id=t.id;
    when 'publish' then
      return jsonb_build_object('id',private.publish(b.id,t.id,p_actor));
    when 'unpublish' then
      update public.bots set live_enabled=false,integration_epoch=integration_epoch+1 where id=t.id;
      delete from private.sessions where bot_id=t.id;
    when 'rollback' then
      select * into r from public.releases where business_id=b.id and bot_id=t.id and id=(p_data->>'releaseId')::uuid;
      if r.id is null or cardinality(t.origins)=0 or
        (select count(*) from public.connections where business_id=b.id and id in (r.generation_id,r.embedding_id) and state='verified')<>2 or
        not exists(select 1 from private.release_sources m join public.sources src on src.id=m.source_id
          where m.release_id=r.id and m.visitor and src.state='active' and src.exposure='visitor')
        then raise exception 'release_ineligible'; end if;
      update public.bots set active_release=r.id,live_enabled=true,integration_epoch=integration_epoch+1 where id=t.id;
    when 'key_create','key_rotate' then
      if p_action='key_rotate' then
        update private.api_keys set revoked_at=now() where business_id=b.id and bot_id=t.id and id=(p_data->>'keyId')::uuid and revoked_at is null
          returning jsonb_build_object('scope',scope,'label',label) into result;
        if not found then raise exception 'key_unavailable'; end if;
      end if;
      if (select count(*) from private.api_keys where bot_id=t.id and revoked_at is null)>=20 then raise exception 'key_quota'; end if;
      insert into private.api_keys(business_id,bot_id,label,masked,digest,scope)
        values(b.id,t.id,coalesce(result->>'label',p_data->>'label'),p_data->>'masked',p_data->>'digest',coalesce(result->>'scope',p_data->>'scope'))
        returning id into target;
      result := jsonb_build_object('id',target);
    when 'key_list' then
      return coalesce((select jsonb_agg(q) from (select id,label,masked,scope,created_at,revoked_at,last_used_at
        from private.api_keys where business_id=b.id and bot_id=t.id order by created_at desc limit 100) q),'[]');
    when 'key_revoke' then
      update private.api_keys set revoked_at=now() where business_id=b.id and bot_id=t.id and id=(p_data->>'keyId')::uuid and revoked_at is null;
      if not found then raise exception 'key_unavailable'; end if;
    when 'team_invite' then
      insert into private.invitations(digest,business_id,email,role) values(p_data->>'digest',b.id,lower(p_data->>'email'),(p_data->>'role')::public.team_role);
    when 'team_update' then
      select role into target_role from public.memberships where business_id=b.id and user_id=target for update;
      if not found then raise exception 'member_unavailable'; end if;
      new_role := (p_data->>'role')::public.team_role;
      if (new_role='owner' or target_role='owner') and actor_role<>'owner' then raise exception 'forbidden' using errcode='42501'; end if;
      if target_role='owner' and new_role is distinct from 'owner' and
        (select count(*) from public.memberships where business_id=b.id and role='owner')<=1 then raise exception 'last_owner'; end if;
      if new_role is null then delete from public.memberships where business_id=b.id and user_id=target;
      else update public.memberships set role=new_role where business_id=b.id and user_id=target; end if;
    when 'settings' then
      update public.businesses set name=p_data->>'name',website=nullif(p_data->>'website',''),contact=p_data->>'contact',
        industry=p_data->>'industry',description=p_data->>'description',retain_history=(p_data->>'retainHistory')::boolean,
        session_hours=(p_data->>'sessionHours')::integer where id=b.id;
      delete from private.sessions where business_id=b.id;
    else raise exception 'unknown_action';
  end case;
  insert into public.audit(business_id,actor,action,detail) values(b.id,p_actor,p_action,jsonb_strip_nulls(jsonb_build_object('id',target)));
  return coalesce(result,'{}'::jsonb);
end $$;

revoke all on function public.rag_admin(uuid,text,uuid,jsonb),public.rag_bootstrap_admin(text),public.rag_workspace(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.rag_admin(uuid,text,uuid,jsonb),public.rag_bootstrap_admin(text),public.rag_workspace(uuid,uuid,text,jsonb) to service_role;

create function public.rag_secret(p_business uuid,p_connection uuid,p_generation integer default null)
returns jsonb language sql security definer set search_path = '' as $$
  select s.payload from private.provider_secrets s
  join public.connections c on (c.business_id,c.id)=(s.business_id,s.connection_id)
  join public.businesses b on b.id=c.business_id
  where b.id=p_business and c.id=p_connection and b.status='approved' and c.state='verified'
    and (p_generation is null or c.generation=p_generation)
$$;

create function public.rag_job(p_action text,p_job uuid default null,p_lease uuid default null,p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare j public.jobs; s public.sources; b public.businesses; c public.connections; t public.bots;
  msg record; item jsonb; vid uuid; dim integer; done_count integer; code text; target uuid;
begin
  if p_action='claim' then
    for msg in select * from pgmq.read('rag_ingest',30,1) loop
      target := (msg.message->>'job')::uuid;
      select * into j from public.jobs where id=target;
      if not found then perform pgmq.delete('rag_ingest',msg.msg_id); continue; end if;
      select * into b from public.businesses where id=j.business_id for update;
      select * into j from public.jobs where id=target for update;
      if j.state not in ('queued','running') then perform pgmq.delete('rag_ingest',msg.msg_id); continue; end if;
      if j.state='running' and j.lease_until>now() then continue; end if;
      select * into s from public.sources where id=j.source_id and business_id=j.business_id;
      select * into c from public.connections where id=j.connection_id and business_id=j.business_id;
      code := case when b.status<>'approved' or b.epoch<>j.epoch then 'approval_required'
        when s.state<>'active' or s.revision<>j.revision then 'source_unavailable'
        when c.state<>'verified' or c.generation<>j.connection_generation then 'connection_unavailable'
        when j.attempts>=3 then 'lease_expired' end;
      if code is not null then
        update public.jobs set state=case when code='lease_expired' then 'failed' else 'cancelled' end,error_code=code,updated_at=now(),lease=null,lease_until=null where id=j.id;
        perform pgmq.delete('rag_ingest',msg.msg_id); continue;
      end if;
      update public.jobs set state='running',attempts=attempts+1,lease=gen_random_uuid(),
        lease_until=now()+interval '28 seconds',progress=5,error_code=null,updated_at=now() where id=j.id returning * into j;
      return jsonb_build_object('job',to_jsonb(j),'source',to_jsonb(s),'profile',c.profile,'messageId',msg.msg_id::text,
        'readyFingerprint',(select fingerprint from public.source_versions where id=s.ready_id and profile=c.profile));
    end loop;
    return null;
  end if;
  select * into j from public.jobs where id=p_job;
  if not found then return null; end if;
  select * into b from public.businesses where id=j.business_id for update;
  select * into j from public.jobs where id=p_job for update;
  if j.state<>'running' or j.lease is distinct from p_lease or j.lease_until<=now() then return null; end if;
  select * into s from public.sources where id=j.source_id and business_id=j.business_id;
  select * into c from public.connections where id=j.connection_id and business_id=j.business_id;
  if b.status<>'approved' or b.epoch<>j.epoch or s.state<>'active' or s.revision<>j.revision
    or c.state<>'verified' or c.generation<>j.connection_generation then
    update public.jobs set state='cancelled',error_code='job_invalidated',updated_at=now(),lease=null,lease_until=null where id=j.id;
    perform pgmq.delete('rag_ingest',(p_data->>'messageId')::bigint);
    return null;
  end if;
  case p_action
    when 'heartbeat' then
      update public.jobs set lease_until=now()+interval '28 seconds',progress=greatest(progress,(p_data->>'progress')::integer),updated_at=now() where id=j.id;
      perform pgmq.set_vt('rag_ingest',(p_data->>'messageId')::bigint,30);
    when 'fail' then
      if (p_data->>'retry')::boolean and j.attempts<3 then
        update public.jobs set state='queued',error_code=p_data->>'code',lease=null,lease_until=null,updated_at=now() where id=j.id;
        perform pgmq.set_vt('rag_ingest',(p_data->>'messageId')::bigint,5*j.attempts);
      else
        update public.jobs set state='failed',error_code=p_data->>'code',lease=null,lease_until=null,updated_at=now() where id=j.id;
        perform pgmq.delete('rag_ingest',(p_data->>'messageId')::bigint);
      end if;
    when 'complete' then
      dim := (p_data->>'dimension')::integer;
      if p_data->>'profile' is distinct from c.profile or dim not in (768,1024,1536) then raise exception 'dimension_mismatch'; end if;
      if not exists(select 1 from public.source_versions where id=s.ready_id and fingerprint=p_data->>'fingerprint' and profile=c.profile) then
        done_count := jsonb_array_length(p_data->'chunks');
        if done_count not between 1 and 220 then raise exception 'chunk_limit'; end if;
        insert into public.source_versions(business_id,source_id,revision,profile,dimension,fingerprint,canonical_url,extracted_title,pages,chunk_count)
          values(b.id,s.id,j.revision,c.profile,dim,p_data->>'fingerprint',p_data->>'canonicalUrl',p_data->>'extractedTitle',(p_data->>'pages')::integer,done_count) returning id into vid;
        for item in select value from jsonb_array_elements(p_data->'chunks') loop
          insert into private.chunks(id,business_id,source_id,version_id,ordinal,body,page,heading)
            values((item->>'id')::uuid,b.id,s.id,vid,(item->>'ordinal')::integer,item->>'body',(item->>'page')::integer,item->>'heading');
          execute format('insert into private.vector_%s values($1,$2::extensions.vector)',dim) using (item->>'id')::uuid,item->>'embedding';
        end loop;
        update public.sources set ready_id=vid where id=s.id;
        -- Only promote a live, explicitly opted-in release. Use the live config and manifest.
        for t in select bt.* from public.bots bt join private.release_sources m on m.release_id=bt.active_release
          join public.releases r on r.id=bt.active_release
          where bt.business_id=b.id and bt.live_enabled and bt.scheduled_publish and m.source_id=s.id and r.profile=c.profile
        loop
          perform private.promote_refresh(b.id,t.id,s.id,vid);
        end loop;
      end if;
      update public.jobs set state='ready',progress=100,lease=null,lease_until=null,updated_at=now() where id=j.id;
      perform pgmq.delete('rag_ingest',(p_data->>'messageId')::bigint);
    else raise exception 'unknown_action';
  end case;
  return '{}'::jsonb;
end $$;

create function private.promote_refresh(p_business uuid,p_bot uuid,p_source uuid,p_version uuid)
returns void language plpgsql security definer set search_path='' as $$
declare t public.bots; r public.releases; new_release uuid; new_version integer;
begin
  select * into t from public.bots where business_id=p_business and id=p_bot and live_enabled and scheduled_publish for update;
  if not found then return; end if;
  select * into r from public.releases where id=t.active_release and business_id=p_business;
  if (select count(*) from public.connections where business_id=p_business and id in (r.generation_id,r.embedding_id) and state='verified')<>2
    then return; end if;
  select max(version)+1 into new_version from public.releases where bot_id=t.id;
  insert into public.releases(business_id,bot_id,version,config,generation_id,embedding_id,profile)
    values(p_business,t.id,new_version,r.config,r.generation_id,r.embedding_id,r.profile) returning id into new_release;
  insert into private.release_sources
    select business_id,bot_id,new_release,source_id,case when source_id=p_source then p_version else version_id end,visitor
    from private.release_sources where release_id=r.id;
  update public.bots set active_release=new_release,integration_epoch=integration_epoch+1 where id=t.id;
  insert into public.audit(business_id,action,detail) values(p_business,'release.scheduled',jsonb_build_object('bot',t.id,'version',new_version));
end $$;

create function public.rag_maintenance(p_worker text,p_purged text[] default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s record;
begin
  insert into private.worker_health values(p_worker,now()) on conflict(worker) do update set seen_at=excluded.seen_at;
  for s in select src.business_id,src.id from public.sources src
    join public.businesses b on b.id=src.business_id and b.status='approved'
    join public.connections c on c.id=src.connection_id and c.state='verified'
    where src.state='active' and src.due_at<=now()
      and not exists(select 1 from public.jobs j where j.source_id=src.id and j.state in ('queued','running')) limit 16
  loop
    begin perform private.enqueue(s.business_id,s.id); exception when raise_exception then null; end;
  end loop;
  delete from private.object_purge where path=any(p_purged) and purge_after<=now();
  delete from private.sessions where expires_at<now();
  delete from private.chat_claims where expires_at<now();
  delete from private.rate_buckets where bucket<now()-interval '2 hours';
  delete from private.chat_slots where expires_at<now();
  delete from private.invitations where expires_at<now();
  delete from private.worker_health where seen_at<now()-interval '1 day';
  delete from public.usage where created_at<now()-interval '90 days';
  delete from public.audit where created_at<now()-interval '365 days';
  delete from public.source_versions v where v.created_at<now()-interval '30 days'
    and not exists(select 1 from public.sources where ready_id=v.id)
    and not exists(select 1 from private.release_sources where version_id=v.id);
  for s in select id,object_path from public.sources where state='uploading' and created_at<now()-interval '1 day' limit 100 for update skip locked loop
    if s.object_path is not null then insert into private.object_purge(path) values(s.object_path) on conflict do nothing; end if;
    update public.sources set state='deleted',object_path=null where id=s.id;
  end loop;
  return coalesce((select jsonb_agg(path) from (select path from private.object_purge where purge_after<=now() order by purge_after limit 50) q),'[]');
end $$;

create function public.rag_runtime(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t public.bots; b public.businesses; r public.releases; k private.api_keys; ss private.sessions;
  slot private.chat_slots; req private.chat_claims; m public.team_role; target uuid; actor uuid;
  channel text:=p_data->>'channel'; caller_id text:=p_data->>'caller'; limit_value integer; num integer;
  threshold float; dims integer; opts jsonb; result jsonb; g uuid; e uuid; task text;
  profile_value text; use_public boolean; active_only boolean;
begin
  if p_action='rate' then
    limit_value := (p_data->>'limit')::integer;
    insert into private.rate_buckets as rb values(p_data->>'key',date_trunc('minute',now()),1)
      on conflict(key,bucket) do update set count=rb.count+1 where rb.count<limit_value returning count into num;
    return jsonb_build_object('allowed',num is not null,'remaining',greatest(limit_value-coalesce(num,limit_value),0),
      'reset',ceil(extract(epoch from date_trunc('minute',now())+interval '1 minute')));
  elsif p_action='release_slot' then
    delete from private.chat_slots where id=(p_data->>'slot')::uuid and caller=caller_id;
    return '{}'::jsonb;
  elsif p_action='finish' then
    update private.chat_claims set state='complete' where caller=caller_id and request_key=p_data->>'requestKey';
    return '{}'::jsonb;
  end if;

  if channel='widget_lookup' then select * into t from public.bots where widget_id=(p_data->>'widgetId')::uuid;
  else select * into t from public.bots where id=(p_data->>'botId')::uuid; end if;
  if not found then raise exception 'unavailable'; end if;
  select * into b from public.businesses where id=t.business_id;
  if p_action='widget_metadata' and channel='widget_lookup' and
    (b.status<>'approved' or not t.live_enabled or t.active_release is null) then
    return jsonb_build_object('origins',t.origins,'config',jsonb_build_object('name','Support chat',
      'greeting','Support chat is currently unavailable.','theme','light','position','right'));
  end if;
  if b.status<>'approved' then raise exception 'unavailable'; end if;
  active_only := channel<>'playground' or coalesce((p_data->>'live')::boolean,false);
  use_public := true;
  if channel='playground' then
    actor := (p_data->>'actor')::uuid;
    select role into m from public.memberships where business_id=b.id and user_id=actor;
    if m is null or m='viewer' or t.business_id is distinct from (p_data->>'businessId')::uuid then raise exception 'unavailable'; end if;
    use_public := coalesce((p_data->>'visitorOnly')::boolean,false);
  elsif channel='api' then
    select * into k from private.api_keys where digest=p_data->>'digest' and bot_id=t.id and business_id=b.id and revoked_at is null;
    if not found then raise exception 'unavailable'; end if;
    caller_id := 'api:'||k.id;
    use_public := k.scope<>'private';
  elsif channel='widget' then
    if not (p_data->>'origin'=any(t.origins)) or (p_data->>'epoch')::integer is distinct from b.epoch
      or (p_data->>'integrationEpoch')::integer is distinct from t.integration_epoch then raise exception 'unavailable'; end if;
  elsif channel<>'widget_lookup' then raise exception 'unavailable';
  end if;

  if active_only then
    if not t.live_enabled or t.active_release is null then raise exception 'unavailable'; end if;
    select * into r from public.releases where business_id=b.id and bot_id=t.id and id=t.active_release;
    g:=r.generation_id; e:=r.embedding_id; opts:=r.config; profile_value:=r.profile;
  else
    g:=(t.draft->>'generationId')::uuid; e:=(t.draft->>'embeddingId')::uuid; opts:=t.draft;
    select profile into profile_value from public.connections where business_id=b.id and id=e and state='verified';
  end if;
  if (select count(*) from public.connections where business_id=b.id and id in (g,e) and state='verified')<>2 then
    raise exception 'models_required';
  end if;
  if channel='widget_lookup' then
    return jsonb_build_object('botId',t.id,'origins',t.origins,'epoch',b.epoch,'integrationEpoch',t.integration_epoch,
      'config',jsonb_build_object('name',opts->>'name','greeting',opts->>'greeting','theme',opts->>'theme','position',opts->>'position'));
  end if;
  if p_action='resolve' then
    if channel='api' then update private.api_keys set last_used_at=now() where id=k.id and (last_used_at is null or last_used_at<now()-interval '1 minute'); end if;
    return jsonb_build_object('businessId',b.id,'botId',t.id,'caller',caller_id,'releaseId',r.id,'config',opts,'generationId',g,
      'embeddingId',e,'profile',profile_value,'visitorOnly',use_public,'epoch',b.epoch,'integrationEpoch',t.integration_epoch,'draftFingerprint',md5(opts::text));
  end if;
  if r.id is distinct from (p_data->>'releaseId')::uuid or (p_data->>'resolvedIntegrationEpoch')::integer is distinct from t.integration_epoch
    or (p_data->>'resolvedEpoch')::integer is distinct from b.epoch
    or (p_data->>'draftFingerprint') is distinct from md5(opts::text) and not active_only then raise exception 'unavailable'; end if;

  case p_action
    when 'check' then
      if not exists(select 1 from private.sessions where id=(p_data->>'sessionId')::uuid and business_id=b.id and bot_id=t.id and caller=caller_id and expires_at>now()) then
        raise exception 'session_unavailable';
      end if;
      return '{}'::jsonb;
    when 'claim' then
      perform pg_advisory_xact_lock(hashtextextended(t.id::text,10));
      if (select count(*) from private.chat_slots where bot_id=t.id and expires_at>now())>=8
        or exists(select 1 from private.chat_slots where bot_id=t.id and caller=caller_id and expires_at>now())
        then raise exception 'chat_busy'; end if;
      if p_data->>'requestKey' is not null then
        insert into private.chat_claims(caller,request_key,fingerprint,expires_at)
          values(caller_id,p_data->>'requestKey',p_data->>'fingerprint',now()+interval '1 hour') on conflict do nothing;
        if not found then
          select * into req from private.chat_claims where caller=caller_id and request_key=p_data->>'requestKey';
          if req.fingerprint is distinct from p_data->>'fingerprint' then raise exception 'idempotency_mismatch'; end if;
          raise exception 'idempotency_used';
        end if;
      end if;
      if p_data->>'sessionId' is null then
        insert into private.sessions(business_id,bot_id,caller,release_id,epoch,integration_epoch,expires_at)
          values(b.id,t.id,caller_id,r.id,b.epoch,t.integration_epoch,now()+make_interval(hours=>b.session_hours)) returning * into ss;
      else
        select * into ss from private.sessions where id=(p_data->>'sessionId')::uuid and business_id=b.id and bot_id=t.id
          and caller=caller_id and release_id is not distinct from r.id and epoch=b.epoch and integration_epoch=t.integration_epoch and expires_at>now();
        if not found then raise exception 'session_unavailable'; end if;
      end if;
      insert into private.chat_slots(business_id,bot_id,caller,expires_at) values(b.id,t.id,caller_id,now()+interval '100 seconds') returning * into slot;
      return jsonb_build_object('sessionId',ss.id,'slot',slot.id,'history',case when b.retain_history then ss.history else '[]'::jsonb end);
    when 'search' then
      dims:=(p_data->>'dimension')::integer;
      if dims not in (768,1024,1536) then raise exception 'dimension_mismatch'; end if;
      threshold:=(opts->>'threshold')::float;
      -- Materialize the scoped set first so cosine ranking is exact inside the assigned corpus.
      execute format('
        with eligible as materialized (
          select x.id,x.body,x.page,x.heading,x.lexical,s.id source_id,s.title,coalesce(sv.canonical_url,s.url) as url,' ||
          '1-(v.embedding operator(extensions.<=>) $1::extensions.vector) score
          from private.chunks x join private.vector_%s v on v.chunk_id=x.id
          join public.sources s on (s.business_id,s.id)=(x.business_id,x.source_id) and s.state=''active''
          join public.source_versions sv on sv.id=x.version_id and sv.profile=$2
          where x.business_id=$3 and (not $4 or s.exposure=''visitor'') and
            (case when $5 then exists(select 1 from private.release_sources m
              where m.business_id=$3 and m.bot_id=$6 and m.release_id=$7 and m.version_id=x.version_id
                and (not $4 or m.visitor))
             else s.ready_id=x.version_id and exists(select 1 from public.bot_sources a where a.business_id=$3 and a.bot_id=$6 and a.source_id=s.id)
             end)
        ), ranked as (
          select *,ts_rank(lexical,plainto_tsquery(''simple'',$8)) lexical_score from eligible
          where score >= $9 or ($10 and lexical @@ plainto_tsquery(''simple'',$8))
        ), fused as (
          select *,row_number() over(order by score desc,id) vec_rank,
            row_number() over(order by lexical_score desc,id) lex_rank from ranked
        ), top_rows as (
          select id,body,page,heading,source_id,title,url,score from fused order by
            case when $10 then (case when score >= $9 then 1.0/(60+vec_rank) else 0 end)
              +case when lexical_score>0 then 1.0/(60+lex_rank) else 0 end else score end desc,id limit $11
        )
        select coalesce(jsonb_agg(to_jsonb(top_rows)),''[]'') from top_rows',dims)
        into result using p_data->>'vector',profile_value,b.id,use_public,active_only,t.id,r.id,
          p_data->>'message',threshold,(opts->>'hybrid')::boolean,(opts->>'topK')::integer;
      return result;
    when 'record' then
      if not exists(select 1 from private.sessions where id=(p_data->>'sessionId')::uuid and business_id=b.id and bot_id=t.id and caller=caller_id) then
        raise exception 'session_unavailable';
      end if;
      insert into public.usage(id,business_id,bot_id,channel,outcome,latency_ms,input_tokens,output_tokens,error_code)
        values((p_data->>'requestId')::uuid,b.id,t.id,channel,p_data->>'outcome',(p_data->>'latency')::integer,
          (p_data->>'inputTokens')::integer,(p_data->>'outputTokens')::integer,p_data->>'error');
      if b.retain_history and p_data->'turn' is not null then
        update private.sessions set history=(
          select coalesce(jsonb_agg(q.value order by q.ordinality),'[]') from
          (select * from jsonb_array_elements(history||jsonb_build_array(p_data->'turn')) with ordinality order by ordinality desc limit 6) q
        ) where id=(p_data->>'sessionId')::uuid and caller=caller_id;
      end if;
      return '{}'::jsonb;
    when 'feedback' then
      update public.usage set feedback=(p_data->>'value')::smallint where id=(p_data->>'requestId')::uuid and business_id=b.id and bot_id=t.id and channel='playground';
      if not found or channel<>'playground' then raise exception 'unavailable'; end if;
      return '{}'::jsonb;
    else raise exception 'unknown_action';
  end case;
end $$;

-- Draft fingerprint is calculated with Postgres JSONB canonical serialization.
create function public.rag_draft_fingerprint(p_business uuid,p_bot uuid,p_actor uuid)
returns text language sql security definer set search_path='' as $$
 select md5(t.draft::text) from public.bots t join public.businesses b on b.id=t.business_id
 join public.memberships m on m.business_id=b.id and m.user_id=p_actor and m.role<>'viewer'
 where t.id=p_bot and b.id=p_business and b.status='approved'
$$;

revoke all on function public.rag_secret(uuid,uuid,integer),public.rag_job(text,uuid,uuid,jsonb),public.rag_maintenance(text,text[]),public.rag_runtime(text,jsonb),public.rag_draft_fingerprint(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.rag_secret(uuid,uuid,integer),public.rag_job(text,uuid,uuid,jsonb),public.rag_maintenance(text,text[]),public.rag_runtime(text,jsonb),public.rag_draft_fingerprint(uuid,uuid,uuid) to service_role;

-- Model the pgmq operations the app calls. Set RAG_TEST_PGMQ_SQL to exercise upstream pgmq.
create schema pgmq;
create table pgmq.messages(id bigint generated always as identity primary key,queue text,message jsonb,visible timestamptz default now());
create function pgmq.create(queue_name text) returns void language plpgsql as $$ begin return; end $$;
create function pgmq.send(queue_name text,payload jsonb) returns bigint language sql as $$
  insert into pgmq.messages(queue,message) values(queue_name,payload) returning id
$$;
create function pgmq.read(queue_name text,timeout integer,quantity integer)
returns table(msg_id bigint,message jsonb) language sql as $$
  with q as (select id from pgmq.messages where queue=queue_name and visible<=now() order by id limit quantity for update skip locked)
  update pgmq.messages m set visible=now()+make_interval(secs=>timeout) from q where m.id=q.id returning m.id,m.message
$$;
create function pgmq.delete(queue_name text,msg_id bigint) returns boolean language sql as $$
  with q as (delete from pgmq.messages where queue=queue_name and id=msg_id returning 1) select exists(select 1 from q)
$$;
create function pgmq.set_vt(queue_name text,msg_id bigint,timeout integer) returns void language sql as $$
  update pgmq.messages set visible=now()+make_interval(secs=>timeout) where queue=queue_name and id=msg_id
$$;

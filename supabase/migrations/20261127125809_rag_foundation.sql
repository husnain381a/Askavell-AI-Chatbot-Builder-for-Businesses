create schema if not exists extensions;
create extension if not exists vector with schema extensions;
create extension if not exists pgmq;
create schema private;
revoke all on schema private from public, anon, authenticated;
select pgmq.create('rag_ingest');

create type public.business_status as enum ('pending','approved','rejected','suspended');
create type public.team_role as enum ('owner','admin','editor','viewer');
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
create function private.new_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin insert into public.profiles(id) values (new.id) on conflict do nothing; return new; end $$;
create trigger rag_profile after insert on auth.users for each row execute function private.new_profile();
insert into public.profiles(id) select id from auth.users on conflict do nothing;

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check(char_length(name) between 2 and 120),
  website text,
  contact text not null,
  industry text not null,
  description text not null,
  status public.business_status not null default 'pending',
  applicant_note text,
  epoch integer not null default 0,
  session_hours integer not null default 24 check(session_hours between 1 and 168),
  retain_history boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.memberships (
  business_id uuid not null references public.businesses on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role public.team_role not null,
  email text not null,
  created_at timestamptz not null default now(),
  primary key (business_id,user_id)
);
create index membership_user on public.memberships(user_id);
create table private.platform_admins (user_id uuid primary key references auth.users on delete cascade);
create table public.audit (
  id bigint generated always as identity primary key,
  business_id uuid references public.businesses on delete set null,
  actor uuid references auth.users on delete set null,
  action text not null,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index audit_business on public.audit(business_id,created_at desc);
create table private.invitations (
  digest text primary key,
  business_id uuid not null references public.businesses on delete cascade,
  email text not null,
  role public.team_role not null check(role <> 'owner'),
  expires_at timestamptz not null default now() + interval '7 days'
);
create table public.connections (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  profile text not null,
  label text not null,
  masked text not null,
  generation integer not null default 1,
  state text not null default 'verified' check(state in ('verified','revoked')),
  tested_at timestamptz not null default now(),
  unique (business_id,id)
);
create table private.provider_secrets (
  business_id uuid not null,
  connection_id uuid not null,
  payload jsonb not null,
  primary key(business_id,connection_id),
  foreign key(business_id,connection_id) references public.connections(business_id,id) on delete cascade
);
create table public.sources (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  kind text not null check(kind in ('text','qa','url','pdf','docx','txt','md','csv')),
  title text not null,
  url text,
  body text,
  object_path text,
  exposure text not null default 'internal' check(exposure in ('internal','visitor')),
  state text not null default 'active' check(state in ('uploading','active','archived','deleted')),
  connection_id uuid not null,
  revision integer not null default 0,
  ready_id uuid,
  refresh_hours integer check(refresh_hours between 6 and 720),
  due_at timestamptz,
  created_at timestamptz not null default now(),
  unique (business_id,id),
  foreign key(business_id,connection_id) references public.connections(business_id,id)
);
create table private.object_purge (
  path text primary key,
  purge_after timestamptz not null default now()
);
create table public.source_versions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  source_id uuid not null,
  revision integer not null,
  profile text not null,
  dimension integer not null check(dimension in (768,1024,1536)),
  fingerprint text not null,
  canonical_url text,
  extracted_title text,
  pages integer not null check(pages > 0),
  chunk_count integer not null check(chunk_count > 0),
  created_at timestamptz not null default now(),
  foreign key(business_id,source_id) references public.sources(business_id,id) on delete cascade,
  unique (business_id,source_id,id), unique(source_id,revision)
);
alter table public.sources add foreign key (business_id,id,ready_id) references public.source_versions(business_id,source_id,id) deferrable initially deferred;
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  source_id uuid not null,
  revision integer not null,
  epoch integer not null,
  connection_id uuid not null,
  connection_generation integer not null,
  state text not null default 'queued' check(state in ('queued','running','ready','failed','cancelled')),
  progress integer not null default 0 check(progress between 0 and 100),
  attempts integer not null default 0,
  lease uuid,
  lease_until timestamptz,
  error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(business_id,source_id) references public.sources(business_id,id) on delete cascade,
  foreign key(business_id,connection_id) references public.connections(business_id,id),
  unique(source_id,revision)
);
create index jobs_business on public.jobs(business_id,created_at desc);
create table private.chunks (
  id uuid primary key,
  business_id uuid not null,
  source_id uuid not null,
  version_id uuid not null,
  ordinal integer not null,
  body text not null,
  page integer,
  heading text,
  lexical tsvector generated always as (to_tsvector('simple'::regconfig,body)) stored,
  foreign key(business_id,source_id,version_id) references public.source_versions(business_id,source_id,id) on delete cascade,
  unique (version_id,ordinal)
);
create index chunks_lexical on private.chunks using gin(lexical);
create table private.vector_768 (chunk_id uuid primary key references private.chunks on delete cascade, embedding extensions.vector(768) not null);
create table private.vector_1024 (chunk_id uuid primary key references private.chunks on delete cascade, embedding extensions.vector(1024) not null);
create table private.vector_1536 (chunk_id uuid primary key references private.chunks on delete cascade, embedding extensions.vector(1536) not null);
create index vector768_cosine on private.vector_768 using hnsw(embedding extensions.vector_cosine_ops);
create index vector1024_cosine on private.vector_1024 using hnsw(embedding extensions.vector_cosine_ops);
create index vector1536_cosine on private.vector_1536 using hnsw(embedding extensions.vector_cosine_ops);

create table public.bots (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses on delete cascade,
  name text not null,
  draft jsonb not null,
  active_release uuid,
  origins text[] not null default '{}',
  widget_id uuid not null default gen_random_uuid() unique,
  integration_epoch integer not null default 0,
  live_enabled boolean not null default false,
  scheduled_publish boolean not null default false,
  created_at timestamptz not null default now(),
  unique(business_id,id)
);
create table public.bot_sources (
  business_id uuid not null,
  bot_id uuid not null,
  source_id uuid not null,
  primary key(bot_id,source_id),
  foreign key(business_id,bot_id) references public.bots(business_id,id) on delete cascade,
  foreign key(business_id,source_id) references public.sources(business_id,id) on delete cascade
);
create table public.releases (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  bot_id uuid not null,
  version integer not null,
  config jsonb not null,
  generation_id uuid not null,
  embedding_id uuid not null,
  profile text not null,
  created_at timestamptz not null default now(),
  foreign key(business_id,bot_id) references public.bots(business_id,id) on delete cascade,
  foreign key(business_id,generation_id) references public.connections(business_id,id),
  foreign key(business_id,embedding_id) references public.connections(business_id,id),
  unique(business_id,bot_id,id), unique(bot_id,version)
);
alter table public.bots add foreign key(business_id,id,active_release) references public.releases(business_id,bot_id,id) deferrable initially deferred;
create table private.release_sources (
  business_id uuid not null, bot_id uuid not null, release_id uuid not null,
  source_id uuid not null, version_id uuid not null, visitor boolean not null,
  primary key(release_id,source_id),
  foreign key(business_id,bot_id,release_id) references public.releases(business_id,bot_id,id) on delete cascade,
  foreign key(business_id,source_id,version_id) references public.source_versions(business_id,source_id,id) on delete cascade
);
create table private.api_keys (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null, bot_id uuid not null,
  label text not null, masked text not null, digest text not null unique,
  scope text not null check(scope in ('visitor','private')),
  revoked_at timestamptz, last_used_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key(business_id,bot_id) references public.bots(business_id,id) on delete cascade
);
create table private.sessions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null, bot_id uuid not null, caller text not null,
  release_id uuid, epoch integer not null, integration_epoch integer not null,
  history jsonb not null default '[]',
  expires_at timestamptz not null,
  foreign key(business_id,bot_id) references public.bots(business_id,id) on delete cascade
);
create table private.chat_claims (
  caller text not null, request_key text not null, fingerprint text not null,
  response jsonb, state text not null default 'running', expires_at timestamptz not null,
  primary key(caller,request_key)
);
create table private.rate_buckets (
  key text not null, bucket timestamptz not null, count integer not null,
  primary key(key,bucket)
);
create table private.chat_slots (
  id uuid primary key default gen_random_uuid(), business_id uuid not null, bot_id uuid not null,
  caller text not null, expires_at timestamptz not null,
  foreign key(business_id,bot_id) references public.bots(business_id,id) on delete cascade
);
create index chat_slots_business on private.chat_slots(business_id,bot_id,expires_at);
create table public.usage (
  id uuid primary key,
  business_id uuid not null, bot_id uuid not null,
  channel text not null, outcome text not null, latency_ms integer not null,
  input_tokens integer, output_tokens integer, error_code text,
  feedback smallint check(feedback in (-1,1)),
  created_at timestamptz not null default now(),
  foreign key(business_id,bot_id) references public.bots(business_id,id) on delete cascade
);
create index usage_business on public.usage(business_id,created_at desc);
create table private.worker_health (worker text primary key, seen_at timestamptz not null);

create function public.rag_member(p_business uuid) returns public.team_role
language sql stable security definer set search_path = '' as $$
  select role from public.memberships where business_id=p_business and user_id=auth.uid()
$$;
create function public.rag_approved_member(p_business uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.rag_member(p_business) is not null and exists(select 1 from public.businesses where id=p_business and status='approved')
$$;
revoke all on function public.rag_member(uuid), public.rag_approved_member(uuid) from public,anon;
grant execute on function public.rag_member(uuid), public.rag_approved_member(uuid) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['profiles','businesses','memberships','audit','connections','sources','source_versions','jobs','bots','bot_sources','releases','usage'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public, anon, authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('grant all on public.%I to service_role',t);
  end loop;
end $$;
create policy own_profile on public.profiles for select to authenticated using(id=auth.uid());
create policy own_business on public.businesses for select to authenticated using(public.rag_member(id) is not null);
create policy own_membership on public.memberships for select to authenticated using(user_id=auth.uid() or public.rag_approved_member(business_id));
do $$
declare t text;
begin
  foreach t in array array['connections','source_versions','jobs','bots','bot_sources','releases','usage'] loop
    execute format('create policy tenant_select on public.%I for select to authenticated using(public.rag_approved_member(business_id))',t);
  end loop;
end $$;
-- Source bodies and object paths are available only through role-checked server RPCs.
revoke select on public.sources from authenticated;
create policy admin_audit on public.audit for select to authenticated using(
  action<>'business.review' and public.rag_approved_member(business_id) and public.rag_member(business_id) in ('owner','admin')
);
insert into storage.buckets(id,name,public,file_size_limit)
values('rag-sources','rag-sources',false,12582912) on conflict(id) do nothing;
-- Uploads use single-object signed Storage grants. No browser listing/reading policy is granted.
revoke all on all tables in schema private from public,anon,authenticated;
revoke all on all functions in schema pgmq from public,anon,authenticated;

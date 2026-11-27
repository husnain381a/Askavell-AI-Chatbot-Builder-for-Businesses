create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create schema storage;
create table auth.users(id uuid primary key,email text not null,email_confirmed_at timestamptz,raw_app_meta_data jsonb not null default '{}');
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
grant usage on schema auth to authenticated;
create table storage.buckets(id text primary key,name text not null,public boolean,file_size_limit bigint);
create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text not null references storage.buckets, name text not null);
alter table storage.objects enable row level security;
grant usage on schema storage to anon,authenticated;
grant select on storage.objects to anon,authenticated;

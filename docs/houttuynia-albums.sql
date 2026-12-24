-- Run once in the dedicated Supabase Free project SQL Editor.
-- Nothing here enables public bucket access or public API table access.
begin;
create table if not exists public.ht_albums (
  id uuid primary key,
  name text not null check (length(name) between 1 and 40),
  description text not null default '' check (length(description)<=160),
  invite_nonce text not null,
  invite_hash text not null unique,
  created_at timestamptz not null default now(),
  cover_id uuid,
  deleting boolean not null default false
);
create table if not exists public.ht_members (
  album_id uuid not null references public.ht_albums(id) on delete cascade,
  device_id uuid not null,
  role text not null check (role in ('owner','member')),
  primary key(album_id,device_id)
);
create table if not exists public.ht_photos (
  id uuid primary key,
  album_id uuid not null references public.ht_albums(id) on delete cascade,
  uploader_id uuid not null,
  author text not null check (length(author) between 1 and 30),
  caption text not null default '' check (length(caption)<=120),
  bytes integer not null check (bytes between 1 and 2250000),
  status text not null default 'pending' check(status in ('pending','ready')),
  created_at timestamptz not null default now()
);
create index if not exists ht_members_device_idx on public.ht_members(device_id);
create index if not exists ht_photos_album_idx on public.ht_photos(album_id,created_at desc);
alter table public.ht_albums enable row level security;
alter table public.ht_members enable row level security;
alter table public.ht_photos enable row level security;
revoke all on public.ht_albums,public.ht_members,public.ht_photos from public,anon,authenticated;
grant select,insert,update,delete on public.ht_albums,public.ht_members,public.ht_photos to service_role;
-- Private JPEG-only bucket. Photos are normalized before upload.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('houttuynia-private-albums','houttuynia-private-albums',false,2000000,array['image/jpeg']::text[])
on conflict (id) do update set public=false,file_size_limit=2000000,allowed_mime_types=array['image/jpeg']::text[];
-- Restrictive policies override broad pre-existing policies, even in a reused project.
drop policy if exists ht_private_album_objects on storage.objects;
create policy ht_private_album_objects on storage.objects as restrictive
 for all to anon,authenticated using(bucket_id <> 'houttuynia-private-albums')
 with check(bucket_id <> 'houttuynia-private-albums');
-- Advisory lock serializes album creation and upload reservation across functions.
create or replace function public.ht_create_album(p_album uuid,p_device uuid,p_name text,p_description text,p_nonce text,p_hash text)
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  perform pg_advisory_xact_lock(71184001);
  if (select count(*) from public.ht_albums)>=50 then raise exception 'ALBUM_LIMIT'; end if;
  insert into public.ht_albums(id,name,description,invite_nonce,invite_hash) values(p_album,p_name,p_description,p_nonce,p_hash);
  insert into public.ht_members(album_id,device_id,role) values(p_album,p_device,'owner');
end $$;
create or replace function public.ht_reserve_photo(p_album uuid,p_device uuid,p_photo uuid,p_author text,p_bytes integer)
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  perform pg_advisory_xact_lock(71184001);
  if not exists(select 1 from public.ht_members m join public.ht_albums a on a.id=m.album_id
    where m.album_id=p_album and m.device_id=p_device and not a.deleting) then raise exception 'NOT_ALLOWED'; end if;
  if p_bytes<1 or p_bytes>2250000 then raise exception 'PHOTO_SIZE'; end if;
  if (select count(*) from public.ht_photos where album_id=p_album)>=1000 then raise exception 'PHOTO_LIMIT'; end if;
  if (select coalesce(sum(bytes),0) from public.ht_photos)+p_bytes > 800000000 then raise exception 'STORAGE_LIMIT'; end if;
  insert into public.ht_photos(id,album_id,uploader_id,author,bytes) values(p_photo,p_album,p_device,p_author,p_bytes);
end $$;
create or replace function public.ht_begin_delete(p_album uuid,p_device uuid)
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  perform pg_advisory_xact_lock(71184001);
  if not exists(select 1 from public.ht_members where album_id=p_album and device_id=p_device and role='owner') then raise exception 'NOT_ALLOWED'; end if;
  if exists(select 1 from public.ht_photos where album_id=p_album and status='pending' and created_at > now()-interval '15 minutes') then raise exception 'UPLOAD_IN_PROGRESS'; end if;
  update public.ht_albums set deleting=true where id=p_album;
end $$;
-- Pending rows reserve storage conservatively. On failed uploads they are removed
-- only after corresponding storage object deletion succeeds.
revoke all on function public.ht_create_album(uuid,uuid,text,text,text,text) from public,anon,authenticated;
revoke all on function public.ht_reserve_photo(uuid,uuid,uuid,text,integer) from public,anon,authenticated;
revoke all on function public.ht_begin_delete(uuid,uuid) from public,anon,authenticated;
grant execute on function public.ht_create_album(uuid,uuid,text,text,text,text),public.ht_reserve_photo(uuid,uuid,uuid,text,integer),public.ht_begin_delete(uuid,uuid) to service_role;
-- Persistent rate limit for unauthenticated guesses (no raw IP addresses).
create table if not exists public.ht_rate (
  key text primary key, window_start timestamptz not null, hits int not null
);
alter table public.ht_rate enable row level security;
revoke all on public.ht_rate from public,anon,authenticated;
grant select,insert,update,delete on public.ht_rate to service_role;
create or replace function public.ht_rate_limit(p_key text,p_max integer)
returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
declare n integer;
begin
 delete from public.ht_rate where window_start<now()-interval '1 day';
 insert into public.ht_rate(key,window_start,hits) values(p_key,now(),1)
 on conflict(key) do update set
 hits=case when ht_rate.window_start<now()-interval '10 minutes' then 1 else ht_rate.hits+1 end,
 window_start=case when ht_rate.window_start<now()-interval '10 minutes' then now() else ht_rate.window_start end
 returning hits into n;
 return n<=p_max;
end $$;
revoke all on function public.ht_rate_limit(text,integer) from public,anon,authenticated;
grant execute on function public.ht_rate_limit(text,integer) to service_role;
-- Join and rotate under the same lock to avoid stale invite races.
create or replace function public.ht_join_album(p_hash text,p_device uuid,p_owner boolean)
returns uuid language plpgsql security invoker set search_path=public,pg_temp as $$
declare aid uuid;
begin
 perform pg_advisory_xact_lock(71184001);
 select id into aid from public.ht_albums where invite_hash=p_hash and not deleting;
 if aid is null then raise exception 'INVALID_INVITE'; end if;
 insert into public.ht_members(album_id,device_id,role) values(aid,p_device,case when p_owner then 'owner' else 'member' end)
 on conflict(album_id,device_id) do update set role=case when p_owner or ht_members.role='owner' then 'owner' else 'member' end;
 return aid;
end $$;
create or replace function public.ht_rotate_album(p_album uuid,p_device uuid,p_nonce text,p_hash text)
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 perform pg_advisory_xact_lock(71184001);
 if not exists(select 1 from public.ht_members m join public.ht_albums a on a.id=m.album_id
   where m.album_id=p_album and m.device_id=p_device and m.role='owner' and not a.deleting) then raise exception 'NOT_ALLOWED'; end if;
 update public.ht_albums set invite_nonce=p_nonce,invite_hash=p_hash where id=p_album;
 delete from public.ht_members where album_id=p_album and role='member';
end $$;
create or replace function public.ht_list_albums(p_device uuid)
returns table(id uuid,name text,description text,created_at timestamptz,cover_id uuid,deleting boolean,role text,photo_count bigint,chosen_cover uuid)
language sql stable security invoker set search_path=public,pg_temp as $$
 select a.id,a.name,a.description,a.created_at,a.cover_id,a.deleting,m.role,
   (select count(*) from public.ht_photos p where p.album_id=a.id and p.status='ready'),
   (select p.id from public.ht_photos p where p.album_id=a.id and p.status='ready' order by (p.id=a.cover_id) desc nulls last,p.created_at desc limit 1)
 from public.ht_members m join public.ht_albums a on a.id=m.album_id where m.device_id=p_device order by a.created_at desc
$$;
revoke all on function public.ht_join_album(text,uuid,boolean),public.ht_rotate_album(uuid,uuid,text,text),public.ht_list_albums(uuid) from public,anon,authenticated;
grant execute on function public.ht_join_album(text,uuid,boolean),public.ht_rotate_album(uuid,uuid,text,text),public.ht_list_albums(uuid) to service_role;
-- This is the conservative reserved photo byte count, not Supabase billing usage.
create or replace function public.ht_usage()
returns bigint language sql stable security invoker set search_path=public,pg_temp as $$
 select coalesce(sum(bytes),0)::bigint from public.ht_photos
$$;
revoke all on function public.ht_usage() from public,anon,authenticated;
grant execute on function public.ht_usage() to service_role;
commit;

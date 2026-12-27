-- Run in the same Singapore Supabase project after houttuynia-albums.sql and houttuynia-accounts.sql.
-- No photo objects, existing albums or membership rows are deleted during initialization.
begin;
alter table public.ht_albums add column if not exists account_mode boolean not null default false;
alter table public.ht_members add column if not exists account_id uuid references public.ht_accounts(id) on delete restrict;
alter table public.ht_photos add column if not exists uploader_account_id uuid references public.ht_accounts(id) on delete restrict;
create index if not exists ht_members_account_idx on public.ht_members(account_id) where account_id is not null;
create index if not exists ht_photos_account_idx on public.ht_photos(uploader_account_id) where uploader_account_id is not null;

-- Legacy invite endpoint must not allow a new device-only member or admin-code escalation in an account album.
create or replace function public.ht_join_album(p_hash text,p_device uuid,p_owner boolean)
returns uuid language plpgsql security invoker set search_path=public,pg_temp as $$
declare aid uuid;
begin
 perform pg_advisory_xact_lock(71184001);
 select id into aid from public.ht_albums where invite_hash=p_hash and not deleting and not account_mode;
 if aid is null then raise exception 'INVALID_INVITE'; end if;
 insert into public.ht_members(album_id,device_id,role) values(aid,p_device,case when p_owner then 'owner' else 'member' end)
 on conflict(album_id,device_id) do update set role=case when p_owner or ht_members.role='owner' then 'owner' else 'member' end
 where ht_members.account_id is null;
 return aid;
end $$;

create or replace function public.ht_rotate_album(p_album uuid,p_device uuid,p_nonce text,p_hash text)
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 perform pg_advisory_xact_lock(71184001);
 if not exists(select 1 from public.ht_members m join public.ht_albums a on a.id=m.album_id
 where m.album_id=p_album and m.device_id=p_device and m.account_id is null and m.role='owner' and not a.deleting and not a.account_mode) then raise exception 'NOT_ALLOWED'; end if;
 update public.ht_albums set invite_nonce=p_nonce,invite_hash=p_hash where id=p_album;
 delete from public.ht_members where album_id=p_album and role='member' and account_id is null;
end $$;

create or replace function public.ht_album_account_create(p_album uuid,p_account uuid,p_name text,p_description text,p_nonce text,p_hash text)
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 perform pg_advisory_xact_lock(71184001);
 if not exists(select 1 from public.ht_accounts where id=p_account and enabled) then raise exception 'NOT_ALLOWED'; end if;
 if (select count(*) from public.ht_albums)>=50 then raise exception 'ALBUM_LIMIT'; end if;
 insert into public.ht_albums(id,name,description,invite_nonce,invite_hash,account_mode) values(p_album,p_name,p_description,p_nonce,p_hash,true);
 insert into public.ht_members(album_id,device_id,account_id,role) values(p_album,p_account,p_account,'owner');
end $$;

create or replace function public.ht_album_account_join(p_hash text,p_account uuid,p_device uuid)
returns uuid language plpgsql security invoker set search_path=public,pg_temp as $$
declare aid uuid;
begin
 perform pg_advisory_xact_lock(71184001);
 if not exists(select 1 from public.ht_accounts where id=p_account and enabled) then raise exception 'NOT_ALLOWED'; end if;
 select id into aid from public.ht_albums where invite_hash=p_hash and not deleting;
 if aid is null then raise exception 'INVALID_INVITE'; end if;
 if exists(select 1 from public.ht_members where album_id=aid and device_id=p_device and account_id is null) then raise exception 'CLAIM_REQUIRED'; end if;
 insert into public.ht_members(album_id,device_id,account_id,role) values(aid,p_account,p_account,'member')
 on conflict(album_id,device_id) do nothing;
 return aid;
end $$;

-- Explicit one-time claim. The existing signed device cookie proves membership; the
-- server supplies the authenticated account ID. Preserve role and photo ownership.
create or replace function public.ht_album_claim(p_album uuid,p_device uuid,p_account uuid,p_nonce text,p_hash text)
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
declare old_role text; old_mode boolean;
begin
 perform pg_advisory_xact_lock(71184001);
 if p_device=p_account or not exists(select 1 from public.ht_accounts where id=p_account and enabled) then raise exception 'NOT_ALLOWED'; end if;
 select m.role,a.account_mode into old_role,old_mode from public.ht_members m join public.ht_albums a on a.id=m.album_id
 where m.album_id=p_album and m.device_id=p_device and m.account_id is null and not a.deleting;
 if old_role is null then raise exception 'NOT_ALLOWED'; end if;
 if exists(select 1 from public.ht_photos where album_id=p_album and uploader_id=p_device and status='pending' and created_at>now()-interval '15 minutes') then raise exception 'UPLOAD_IN_PROGRESS'; end if;
 insert into public.ht_members(album_id,device_id,account_id,role) values(p_album,p_account,p_account,old_role)
 on conflict(album_id,device_id) do update set role=case when ht_members.role='owner' or excluded.role='owner' then 'owner' else 'member' end
 where ht_members.account_id=p_account;
 if not exists(select 1 from public.ht_members where album_id=p_album and account_id=p_account and device_id=p_account) then raise exception 'NOT_ALLOWED'; end if;
 update public.ht_photos set uploader_id=p_account,uploader_account_id=p_account where album_id=p_album and uploader_id=p_device and uploader_account_id is null;
 delete from public.ht_members where album_id=p_album and device_id=p_device and account_id is null;
 if old_role='owner' and not old_mode then
  update public.ht_albums set account_mode=true,invite_nonce=p_nonce,invite_hash=p_hash where id=p_album;
 end if;
end $$;

-- Account and legacy members are listed separately. Claim is never automatic.
create or replace function public.ht_album_list_v2(p_device uuid,p_account uuid)
returns table(id uuid,name text,description text,created_at timestamptz,cover_id uuid,deleting boolean,role text,photo_count bigint,chosen_cover uuid,account_mode boolean,claimable boolean)
language sql stable security invoker set search_path=public,pg_temp as $$
 select a.id,a.name,a.description,a.created_at,a.cover_id,a.deleting,m.role,
  (select count(*) from public.ht_photos p where p.album_id=a.id and p.status='ready'),
  (select p.id from public.ht_photos p where p.album_id=a.id and p.status='ready' order by (p.id=a.cover_id) desc nulls last,p.created_at desc limit 1),
  a.account_mode,(p_account is not null and m.account_id is null)
 from public.ht_members m join public.ht_albums a on a.id=m.album_id
 where (m.device_id=p_device and m.account_id is null)
 or (p_account is not null and m.device_id=p_account and m.account_id=p_account)
 order by a.created_at desc
$$;

create or replace function public.ht_album_reserve_v2(p_album uuid,p_principal uuid,p_account uuid,p_photo uuid,p_author text,p_bytes integer)
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
declare actual_author text;
begin
 perform pg_advisory_xact_lock(71184001);
 if not exists(select 1 from public.ht_members m join public.ht_albums a on a.id=m.album_id
 where m.album_id=p_album and m.device_id=p_principal and m.account_id is not distinct from p_account and not a.deleting) then raise exception 'NOT_ALLOWED'; end if;
 if p_account is not null then
  select nickname into actual_author from public.ht_accounts where id=p_account and enabled;
  if actual_author is null then raise exception 'NOT_ALLOWED'; end if;
 else actual_author=p_author; end if;
 if p_bytes<1 or p_bytes>2250000 then raise exception 'PHOTO_SIZE'; end if;
 if (select count(*) from public.ht_photos where album_id=p_album)>=1000 then raise exception 'PHOTO_LIMIT'; end if;
 if (select coalesce(sum(bytes),0) from public.ht_photos)+p_bytes>800000000 then raise exception 'STORAGE_LIMIT'; end if;
 insert into public.ht_photos(id,album_id,uploader_id,uploader_account_id,author,bytes) values(p_photo,p_album,p_principal,p_account,actual_author,p_bytes);
end $$;

-- Rotate only the invitation, not the people. Removing one member also rotates the
-- invitation atomically, so the removed member cannot reuse an old copied code.
create or replace function public.ht_album_manage_members(p_album uuid,p_principal uuid,p_account uuid,p_platform_admin boolean,p_target uuid,p_nonce text,p_hash text)
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 perform pg_advisory_xact_lock(71184001);
 if not p_platform_admin and not exists(select 1 from public.ht_members m join public.ht_albums a on a.id=m.album_id
 where m.album_id=p_album and m.device_id=p_principal and m.account_id is not distinct from p_account and m.role='owner' and not a.deleting) then raise exception 'NOT_ALLOWED'; end if;
 if not exists(select 1 from public.ht_albums where id=p_album and not deleting) then raise exception 'NOT_ALLOWED'; end if;
 if p_target is not null then
  delete from public.ht_members where album_id=p_album and device_id=p_target and role='member';
  if not found then raise exception 'NOT_ALLOWED'; end if;
 end if;
 update public.ht_albums set invite_nonce=p_nonce,invite_hash=p_hash where id=p_album;
end $$;

-- Administrative metadata only. No photo URLs, photo content, invitation codes or password data.
create or replace function public.ht_album_admin_list()
returns table(id uuid,name text,description text,created_at timestamptz,deleting boolean,account_mode boolean,photo_count bigint,bytes bigint,member_count bigint,owners jsonb)
language sql stable security invoker set search_path=public,pg_temp as $$
 select a.id,a.name,a.description,a.created_at,a.deleting,a.account_mode,
 (select count(*) from public.ht_photos p where p.album_id=a.id and p.status='ready'),
 (select coalesce(sum(p.bytes),0)::bigint from public.ht_photos p where p.album_id=a.id),
 (select count(*) from public.ht_members m where m.album_id=a.id),
 (select coalesce(jsonb_agg(coalesce(u.nickname,'旧设备管理员')),'[]'::jsonb) from public.ht_members m left join public.ht_accounts u on u.id=m.account_id where m.album_id=a.id and m.role='owner')
 from public.ht_albums a order by a.created_at desc
$$;

revoke all on function public.ht_album_account_create(uuid,uuid,text,text,text,text),public.ht_album_account_join(text,uuid,uuid),public.ht_album_claim(uuid,uuid,uuid,text,text),public.ht_album_list_v2(uuid,uuid),public.ht_album_reserve_v2(uuid,uuid,uuid,uuid,text,integer),public.ht_album_manage_members(uuid,uuid,uuid,boolean,uuid,text,text),public.ht_album_admin_list() from public,anon,authenticated;
grant execute on function public.ht_album_account_create(uuid,uuid,text,text,text,text),public.ht_album_account_join(text,uuid,uuid),public.ht_album_claim(uuid,uuid,uuid,text,text),public.ht_album_list_v2(uuid,uuid),public.ht_album_reserve_v2(uuid,uuid,uuid,uuid,text,integer),public.ht_album_manage_members(uuid,uuid,uuid,boolean,uuid,text,text),public.ht_album_admin_list() to service_role;
commit;

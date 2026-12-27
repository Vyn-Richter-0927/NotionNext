-- Run in the existing Singapore Supabase project after the album account upgrade.
-- Adds text-only photo interactions. Existing albums and photos are not changed.
begin;
create table if not exists public.ht_photo_likes (
 photo_id uuid not null references public.ht_photos(id) on delete cascade,
 account_id uuid not null references public.ht_accounts(id) on delete restrict,
 created_at timestamptz not null default now(),
 primary key(photo_id,account_id)
);
create table if not exists public.ht_photo_comments (
 id uuid primary key,
 photo_id uuid not null references public.ht_photos(id) on delete cascade,
 account_id uuid not null references public.ht_accounts(id) on delete restrict,
 reply_to uuid,
 body text not null check(char_length(body)<=300),
 created_at timestamptz not null default now(),
 deleted_at timestamptz,
 unique(photo_id,id),
 foreign key(photo_id,reply_to) references public.ht_photo_comments(photo_id,id) on delete cascade,
 check((deleted_at is null and char_length(btrim(body)) between 1 and 300) or (deleted_at is not null and body=''))
);
create index if not exists ht_photo_comments_timeline on public.ht_photo_comments(photo_id,created_at,id);
create index if not exists ht_photo_comments_rate on public.ht_photo_comments(account_id,created_at);
alter table public.ht_photo_likes enable row level security;
alter table public.ht_photo_comments enable row level security;
revoke all on public.ht_photo_likes,public.ht_photo_comments from public,anon,authenticated;
grant select,insert,update,delete on public.ht_photo_likes,public.ht_photo_comments to service_role;

-- A single service-only call checks membership, mutates (if requested), and returns
-- the updated view. No global feed, public endpoint, or administrator bypass.
create or replace function public.ht_photo_interact(
 p_album uuid,p_photo uuid,p_account uuid,p_action text,p_comment uuid,p_reply uuid,p_body text
) returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare member_role text; existing public.ht_photo_comments%rowtype; result jsonb;
begin
 perform pg_advisory_xact_lock(71184001);
 select m.role into member_role
 from public.ht_members m join public.ht_albums a on a.id=m.album_id
 join public.ht_accounts u on u.id=m.account_id
 join public.ht_photos p on p.album_id=a.id
 where m.album_id=p_album and m.device_id=p_account and m.account_id=p_account
 and p.id=p_photo and p.status='ready' and not a.deleting and u.enabled;
 if member_role is null then raise exception 'NOT_ALLOWED'; end if;
 if p_action='like' then
  if not exists(select 1 from public.ht_photo_likes where photo_id=p_photo and account_id=p_account)
   and (select count(*) from public.ht_photo_likes)>=50000 then raise exception 'LIKE_LIMIT'; end if;
  insert into public.ht_photo_likes(photo_id,account_id) values(p_photo,p_account) on conflict do nothing;
 elsif p_action='unlike' then
  delete from public.ht_photo_likes where photo_id=p_photo and account_id=p_account;
 elsif p_action='comment' then
  if p_comment is null or p_body is null or char_length(btrim(p_body)) not between 1 and 300
   or btrim(p_body) ~ '^[[:space:]]*$' then raise exception 'INVALID_COMMENT'; end if;
  select * into existing from public.ht_photo_comments where id=p_comment;
  if found then
   if existing.photo_id<>p_photo or existing.account_id<>p_account or existing.deleted_at is not null
    or existing.body<>btrim(p_body) or existing.reply_to is distinct from p_reply then raise exception 'INVALID_COMMENT'; end if;
  else
   if p_reply is not null and not exists(select 1 from public.ht_photo_comments c where c.id=p_reply and c.photo_id=p_photo and c.deleted_at is null) then raise exception 'INVALID_REPLY'; end if;
   if (select count(*) from public.ht_photo_comments where account_id=p_account and created_at>now()-interval '1 minute')>=6 then raise exception 'COMMENT_RATE'; end if;
   if (select count(*) from public.ht_photo_comments where photo_id=p_photo)>=200
    or (select count(*) from public.ht_photo_comments)>=20000 then raise exception 'COMMENT_LIMIT'; end if;
   insert into public.ht_photo_comments(id,photo_id,account_id,reply_to,body) values(p_comment,p_photo,p_account,p_reply,btrim(p_body));
  end if;
 elsif p_action='delete-comment' then
  update public.ht_photo_comments set body='',deleted_at=now()
  where id=p_comment and photo_id=p_photo and deleted_at is null and (account_id=p_account or member_role='owner');
  if not found then
   if not exists(select 1 from public.ht_photo_comments where id=p_comment and photo_id=p_photo and deleted_at is not null and (account_id=p_account or member_role='owner')) then raise exception 'NOT_ALLOWED'; end if;
  end if;
 elsif p_action<>'read' or p_action is null then raise exception 'INVALID_COMMENT';
 end if;
 select jsonb_build_object(
  'available',true,
  'likes',(select count(*) from public.ht_photo_likes l where l.photo_id=p_photo),
  'liked',exists(select 1 from public.ht_photo_likes l where l.photo_id=p_photo and l.account_id=p_account),
  'comments',coalesce((select jsonb_agg(jsonb_build_object(
   'id',c.id,'nickname',u.nickname,'body',c.body,'createdAt',c.created_at,
   'replyTo',case when parent.id is null then null when parent.deleted_at is not null then '已删除的评论' else pu.nickname end,
   'canDelete',(c.account_id=p_account or member_role='owner')
  ) order by c.created_at,c.id)
  from public.ht_photo_comments c join public.ht_accounts u on u.id=c.account_id
  left join public.ht_photo_comments parent on parent.id=c.reply_to and parent.photo_id=c.photo_id
  left join public.ht_accounts pu on pu.id=parent.account_id
  where c.photo_id=p_photo and c.deleted_at is null),'[]'::jsonb)
 ) into result;
 return result;
end $$;
revoke all on function public.ht_photo_interact(uuid,uuid,uuid,text,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.ht_photo_interact(uuid,uuid,uuid,text,uuid,uuid,text) to service_role;
commit;

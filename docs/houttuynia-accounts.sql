-- Run in the existing Singapore Supabase project. Adds only new account tables/functions.
begin;
create table if not exists public.ht_accounts (
 id uuid primary key, username text not null unique check(username ~ '^[a-z0-9_]{3,24}$'),
 nickname text not null check(char_length(nickname) between 1 and 16),
 password_hash text not null check(length(password_hash) between 80 and 256),
 avatar_id text not null default 'default' check(avatar_id ~ '^[a-z0-9_-]{1,32}$'),
 enabled boolean not null default true, created_at timestamptz not null default now()
);
create table if not exists public.ht_account_invites (
 id uuid primary key, code_hash text not null unique check(length(code_hash)=64),
 label text not null default '' check(char_length(label)<=40),
 max_uses integer not null check(max_uses between 1 and 20),
 used_count integer not null default 0 check(used_count>=0 and used_count<=max_uses),
 expires_at timestamptz not null, revoked boolean not null default false,
 created_at timestamptz not null default now()
);
create table if not exists public.ht_account_sessions (
 token_hash text primary key check(length(token_hash)=64),
 account_id uuid not null references public.ht_accounts(id) on delete cascade,
 expires_at timestamptz not null, created_at timestamptz not null default now()
);
create index if not exists ht_account_sessions_account_idx on public.ht_account_sessions(account_id);
create table if not exists public.ht_account_rate (
 bucket text primary key, window_start timestamptz not null, hits integer not null check(hits>=0)
);
alter table public.ht_accounts enable row level security;
alter table public.ht_account_invites enable row level security;
alter table public.ht_account_sessions enable row level security;
alter table public.ht_account_rate enable row level security;
revoke all on public.ht_accounts,public.ht_account_invites,public.ht_account_sessions,public.ht_account_rate from public,anon,authenticated;
grant select,insert,update,delete on public.ht_accounts,public.ht_account_invites,public.ht_account_sessions,public.ht_account_rate to service_role;
-- Shared lock serializes invite use, account limit and disable/session operations.
create or replace function public.ht_account_register(p_id uuid,p_username text,p_nickname text,p_password_hash text,p_invite_hash text)
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 perform pg_advisory_xact_lock(71184002);
 if (select count(*) from public.ht_accounts)>=100 then raise exception 'ACCOUNT_LIMIT'; end if;
 update public.ht_account_invites set used_count=used_count+1
 where code_hash=p_invite_hash and not revoked and expires_at>now() and used_count<max_uses;
 if not found then raise exception 'INVALID_INVITE'; end if;
 insert into public.ht_accounts(id,username,nickname,password_hash) values(p_id,p_username,p_nickname,p_password_hash);
end $$;
create or replace function public.ht_account_rate_check(p_bucket text,p_limit integer)
returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
declare n integer;
begin
 if length(p_bucket)>100 or p_limit<1 or p_limit>300 then return false; end if;
 delete from public.ht_account_rate where window_start<now()-interval '1 hour';
 insert into public.ht_account_rate as r (bucket,window_start,hits) values(p_bucket,now(),1)
 on conflict(bucket) do update set
 window_start=case when r.window_start<=now()-interval '10 minutes' then now() else r.window_start end,
 hits=case when r.window_start<=now()-interval '10 minutes' then 1 else least(r.hits+1,301) end
 returning hits into n;
 return n<=p_limit;
end $$;
create or replace function public.ht_account_issue_session(p_account uuid,p_hash text,p_password_hash text)
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 perform pg_advisory_xact_lock(71184002);
 if not exists(select 1 from public.ht_accounts where id=p_account and enabled and password_hash=p_password_hash) then raise exception 'ACCOUNT_DENIED'; end if;
 delete from public.ht_account_sessions where expires_at<=now();
 delete from public.ht_account_sessions where account_id=p_account and token_hash in
 (select token_hash from public.ht_account_sessions where account_id=p_account order by created_at desc,token_hash offset 9);
 insert into public.ht_account_sessions(token_hash,account_id,expires_at) values(p_hash,p_account,now()+interval '30 days');
end $$;
create or replace function public.ht_account_set_enabled(p_account uuid,p_enabled boolean)
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 perform pg_advisory_xact_lock(71184002);
 update public.ht_accounts set enabled=p_enabled where id=p_account;
 if not found then raise exception 'ACCOUNT_MISSING'; end if;
 delete from public.ht_account_sessions where account_id=p_account;
end $$;
create or replace function public.ht_account_change_password(p_account uuid,p_old_hash text,p_new_hash text)
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 perform pg_advisory_xact_lock(71184002);
 update public.ht_accounts set password_hash=p_new_hash where id=p_account and enabled and password_hash=p_old_hash;
 if not found then raise exception 'ACCOUNT_DENIED'; end if;
 delete from public.ht_account_sessions where account_id=p_account;
end $$;
create or replace function public.ht_account_create_invite(p_id uuid,p_hash text,p_label text,p_uses integer,p_days integer)
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 perform pg_advisory_xact_lock(71184002);
 if p_days<1 or p_days>30 or p_uses<1 or p_uses>20 then raise exception 'INVALID_INVITE'; end if;
 if (select count(*) from public.ht_account_invites where not revoked and expires_at>now() and used_count<max_uses)>=50 then raise exception 'INVITE_LIMIT'; end if;
 insert into public.ht_account_invites(id,code_hash,label,max_uses,expires_at) values(p_id,p_hash,p_label,p_uses,now()+make_interval(days=>p_days));
end $$;
revoke all on function public.ht_account_register(uuid,text,text,text,text), public.ht_account_rate_check(text,integer), public.ht_account_issue_session(uuid,text,text), public.ht_account_set_enabled(uuid,boolean), public.ht_account_change_password(uuid,text,text), public.ht_account_create_invite(uuid,text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.ht_account_register(uuid,text,text,text,text), public.ht_account_rate_check(text,integer), public.ht_account_issue_session(uuid,text,text), public.ht_account_set_enabled(uuid,boolean), public.ht_account_change_password(uuid,text,text), public.ht_account_create_invite(uuid,text,text,integer,integer) to service_role;
commit;

-- Additive migration: private per-account ledger snapshots.
begin;
create table if not exists public.ht_ledger_state (
  account_id uuid primary key references public.ht_accounts(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  payload jsonb not null default '{"version":1,"bills":[]}'::jsonb,
  updated_at timestamptz not null default now(),
  check (octet_length(payload::text) <= 1000000)
);
alter table public.ht_ledger_state enable row level security;
revoke all on public.ht_ledger_state from public, anon, authenticated;
grant select, insert, update, delete on public.ht_ledger_state to service_role;

create or replace function public.ht_ledger_read(p_account uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare r public.ht_ledger_state%rowtype;
begin
  if not exists (select 1 from public.ht_accounts where id=p_account and enabled) then
    raise exception 'ACCOUNT_DENIED';
  end if;
  select * into r from public.ht_ledger_state where account_id=p_account;
  return jsonb_build_object('revision',coalesce(r.revision,0),'payload',coalesce(r.payload,'{"version":1,"bills":[]}'::jsonb));
end;
$$;
create or replace function public.ht_ledger_save(p_account uuid,p_expected integer,p_payload jsonb)
returns integer language plpgsql security invoker set search_path = '' as $$
declare v integer;
begin
  if not exists (select 1 from public.ht_accounts where id=p_account and enabled) then
    raise exception 'ACCOUNT_DENIED';
  end if;
  if p_expected is null or p_expected < 0 or p_payload is null or
     jsonb_typeof(p_payload) is distinct from 'object' or
     p_payload->>'version' is distinct from '1' or
     jsonb_typeof(p_payload->'bills') is distinct from 'array' or
     octet_length(p_payload::text)>1000000 then raise exception 'INVALID_LEDGER'; end if;
  if jsonb_array_length(p_payload->'bills')>200 then raise exception 'INVALID_LEDGER'; end if;
  perform pg_advisory_xact_lock(hashtextextended('ht_ledger:'||p_account::text,0));
  select revision into v from public.ht_ledger_state where account_id=p_account;
  if coalesce(v,0)<>p_expected then raise exception 'LEDGER_CONFLICT'; end if;
  v:=p_expected+1;
  insert into public.ht_ledger_state(account_id,revision,payload) values(p_account,v,p_payload)
  on conflict(account_id) do update set revision=excluded.revision,payload=excluded.payload,updated_at=now();
  return v;
end;
$$;
revoke all on function public.ht_ledger_read(uuid) from public,anon,authenticated;
revoke all on function public.ht_ledger_save(uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.ht_ledger_read(uuid) to service_role;
grant execute on function public.ht_ledger_save(uuid,integer,jsonb) to service_role;
commit;

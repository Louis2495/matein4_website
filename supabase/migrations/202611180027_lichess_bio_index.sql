-- Only the Detective service can look up the keyed words. No bios or queries are stored.
create table public.detective_lichess (
  username text primary key check (username ~ '^[a-z0-9][a-z0-9_-]{1,29}$'),
  words text[] not null check (cardinality(words) between 1 and 120),
  checked_at timestamptz not null default now()
);
alter table public.detective_lichess enable row level security;
revoke all on public.detective_lichess from public, anon, authenticated;
grant select, insert, update, delete on public.detective_lichess to service_role;
create index detective_words on public.detective_lichess using gin(words);
create index detective_expiry on public.detective_lichess(checked_at desc);

create function public.refresh_detective_lichess(entries jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.detective_lichess where checked_at < now() - interval '30 days'
    or username in (select e->>'username' from jsonb_array_elements(entries) e);
  insert into public.detective_lichess(username,words)
    select username, words from jsonb_to_recordset(entries) as t(username text, words text[])
    where cardinality(words)>0
    on conflict(username) do update set words=excluded.words, checked_at=now();
  delete from public.detective_lichess where username in (
    select username from public.detective_lichess order by checked_at desc offset 20000
  );
end;
$$;
revoke all on function public.refresh_detective_lichess(jsonb) from public, anon, authenticated;
grant execute on function public.refresh_detective_lichess(jsonb) to service_role;

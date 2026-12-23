-- Match the public name used by screenName(). Never rewrite the display value.
create function public.login_name_key(display_name text, handle text) returns text
language sql immutable set search_path = '' as $$
  select lower(coalesce(nullif(btrim(display_name),''),
    case when btrim(handle) !~* '^player_' then btrim(handle) end))
$$;
create index profiles_login_name on public.profiles (public.login_name_key(screen_name,username));

-- Existing duplicates retain email access. Serialize competing new claims with
-- the same advisory lock used for name reservations.
create function public.check_login_name() returns trigger
language plpgsql security definer set search_path = '' as $$
declare candidate text := public.login_name_key(new.screen_name,new.username);
begin
  if candidate is null or (tg_op = 'UPDATE' and candidate = public.login_name_key(old.screen_name,old.username)) then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(candidate,1020));
  if exists (select 1 from public.profiles p where p.id <> new.id
             and public.login_name_key(p.screen_name,p.username) = candidate) then
    raise exception 'That username is already taken. Choose another.' using errcode='23505';
  end if;
  return new;
end $$;
revoke all on function public.check_login_name() from public, anon, authenticated;
create trigger unique_login_name before insert or update of screen_name,username on public.profiles
for each row execute function public.check_login_name();

-- Hold only the latest attempt window per account. Email sign-in is unaffected.
create table public.username_login_limits (
  account uuid primary key references auth.users(id) on delete cascade,
  started timestamptz not null,
  attempts integer not null
);
alter table public.username_login_limits enable row level security;
revoke all on public.username_login_limits from public, anon, authenticated;

create function public.resolve_login_name(p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  matches uuid[];
  allowed boolean;
begin
  if char_length(btrim(p_name)) not between 2 and 32 then return null; end if;
  select array(select id from public.profiles
    where public.login_name_key(screen_name,username) = lower(btrim(p_name)) limit 2) into matches;
  if cardinality(matches) <> 1 then return null; end if;

  insert into public.username_login_limits as limits values(matches[1],now(),1)
  on conflict (account) do update set
    started = case when limits.started <= now()-interval '1 minute' then now() else limits.started end,
    attempts = case when limits.started <= now()-interval '1 minute' then 1 else limits.attempts+1 end
  returning attempts <= 10 into allowed;
  if not allowed then return null; end if;
  return (select jsonb_build_object('id',id,'email',email) from auth.users where id=matches[1]);
end $$;
revoke all on function public.resolve_login_name(text) from public, anon, authenticated;
grant execute on function public.resolve_login_name(text) to service_role;

-- Give signup a useful error before Auth's profile trigger runs.
create or replace function public.username_is_reserved(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.reserved_usernames
    where name_key = lower(btrim(p_name)) and reserved_by is distinct from auth.uid()
  ) or exists (
    select 1 from public.profiles
    where public.login_name_key(screen_name,username) = lower(btrim(p_name))
      and id is distinct from auth.uid()
  )
$$;

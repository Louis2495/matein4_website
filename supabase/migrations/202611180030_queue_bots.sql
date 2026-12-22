-- One site-wide setting. Generate the roster once so each level stays consistent.
create table public.queue_bot_settings (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default true,
  ratings int[] not null
);
insert into public.queue_bot_settings (ratings)
select array_agg(level + (case when level=400 then 1 when random() < .5 then -1 else 1 end)
  * (1 + floor(random()*9)::int + 10*floor(random()*2)::int) order by level)
from generate_series(400,2100,100) level;
alter table public.queue_bot_settings enable row level security;
revoke all on public.queue_bot_settings from public, anon, authenticated;

create function public.queue_bots_enabled() returns boolean
language sql stable security definer set search_path='' as $$
  select enabled from public.queue_bot_settings where singleton
$$;

create function public.set_queue_bots_enabled(p_enabled boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
  if public.is_site_admin() is not true then
    raise exception 'Administrator access required.' using errcode='42501';
  end if;
  update public.queue_bot_settings set enabled=p_enabled where singleton;
end $$;

create function public.schedule_queue_bot() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.mode='standard' and new.variant='chess' and new.status='waiting'
    and new.state ? 'clock' and not (new.settings ? 'invitedFriend')
    and public.queue_bots_enabled() then
    new.settings := new.settings || jsonb_build_object('botAt',
      floor(extract(epoch from clock_timestamp())*1000 + 2000 + random()*3000)::bigint);
  end if;
  return new;
end $$;
create trigger schedule_queue_bot before insert on public.rooms
for each row execute function public.schedule_queue_bot();

-- Only the waiting host can request the fallback. Return milliseconds left,
-- zero on success or -1 when the seat is no longer eligible.
create function public.claim_queue_bot(p_room uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare
  game public.rooms;
  actor uuid := auth.uid();
  stamp bigint;
  rating_value int;
begin
  if actor is null or public.active_online_account(actor) is not true then return -1; end if;
  select * into game from public.rooms where id=p_room and host=actor for update;
  if not found or game.status <> 'waiting' or game.mode <> 'standard' or game.variant <> 'chess'
    or game.settings ? 'invitedFriend' or not (game.settings ? 'botAt')
    or jsonb_array_length(game.members) <> 1 or game.state->>'result' <> '*'
    or not public.queue_bots_enabled() then return -1; end if;
  stamp := floor(extract(epoch from clock_timestamp())*1000)::bigint;
  if (game.settings->>'botAt')::bigint > stamp then
    return (game.settings->>'botAt')::bigint - stamp;
  end if;
  select candidate into rating_value
    from public.queue_bot_settings s cross join unnest(s.ratings) candidate
    join public.profiles p on p.id=actor
    where s.enabled
    order by abs(candidate - p.rating) + random()*130 limit 1;
  if rating_value is null then return -1; end if;
  update public.rooms set status='playing', revision=revision+1, updated_at=now(),
    settings=(settings-'botAt') || jsonb_build_object('bot',true,'botRating',rating_value),
    state=jsonb_set(state,'{clock,startedAt}',to_jsonb(stamp))
    where id=p_room;
  return 0;
end $$;

revoke all on function public.queue_bots_enabled(), public.set_queue_bots_enabled(boolean),
  public.schedule_queue_bot(), public.claim_queue_bot(uuid) from public, anon, authenticated;
grant execute on function public.queue_bots_enabled(), public.set_queue_bots_enabled(boolean),
  public.claim_queue_bot(uuid) to authenticated;

-- Renew human-only searches and persist the choice across tabs and reloads.
create function public.wait_for_human(p_room uuid) returns void
language sql security definer set search_path='' as $$
  update public.rooms
    set settings=settings-'botAt', updated_at=now(),
        revision=revision + case when settings ? 'botAt' then 1 else 0 end
    where id=p_room and host=auth.uid() and status='waiting' and mode='standard'
      and variant='chess' and not (settings ? 'invitedFriend') and state ? 'clock'
      and (settings ? 'botAt' or updated_at < now()-interval '15 seconds')
$$;
revoke all on function public.wait_for_human(uuid) from public, anon;
grant execute on function public.wait_for_human(uuid) to authenticated;

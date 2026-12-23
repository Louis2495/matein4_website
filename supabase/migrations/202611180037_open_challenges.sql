-- Manual challenges use the standard room clock and heartbeat, without automatic pairing.
create or replace function public.schedule_queue_bot() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.mode='standard' and new.variant='chess' and new.status='waiting'
    and new.state ? 'clock' and not (new.settings ? 'invitedFriend')
    and not (new.settings ? 'lobby') and public.queue_bots_enabled() then
    new.settings := new.settings || jsonb_build_object('botAt',
      floor(extract(epoch from clock_timestamp())*1000 + 2000 + random()*3000)::bigint);
  end if;
  return new;
end $$;

create or replace view public.room_lobby with(security_invoker=true) as
 select id,name,mode,variant,status,
 jsonb_array_length(members) + case when variant='bughouse' then public.bughouse_reserved_seats(id) else 0 end as member_count,
 updated_at,coalesce((settings->>'timeControlSeconds')::integer,0) as time_control,
 coalesce((settings->>'incrementSeconds')::integer,0) as increment_seconds
 from public.rooms where status not in ('finished','cancelled') and (variant='bughouse' or not(settings ? 'invitedFriend'))
   and not (settings ? 'lobby');

create index rooms_open_challenges on public.rooms(updated_at desc)
  where status='waiting' and settings ? 'lobby';

create view public.open_challenges with (security_invoker=true) as
  select r.id, r.host, p.screen_name, p.username, p.rating,
    (r.settings->>'timeControlSeconds')::integer as seconds,
    (r.settings->>'incrementSeconds')::integer as increment,
    r.created_at
  from public.rooms r join public.profiles p on p.id=r.host
  where r.settings ? 'lobby' and r.mode='standard' and r.variant='chess'
    and r.status='waiting' and jsonb_array_length(r.members)=1
    and not (r.settings ? 'invitedFriend') and not (r.settings ? 'botAt')
    and r.updated_at >= now()-interval '45 seconds'
    and public.can_view_player_content(r.host);
revoke all on public.open_challenges from public, anon;
grant select on public.open_challenges to authenticated;

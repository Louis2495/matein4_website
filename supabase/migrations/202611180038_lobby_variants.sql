-- Include two-player variants and refresh waiting hosts even without a standard clock.
create or replace view public.open_challenges with (security_invoker=true) as
  select r.id, r.host, p.screen_name, p.username, p.rating,
    (r.settings->>'timeControlSeconds')::integer as seconds,
    (r.settings->>'incrementSeconds')::integer as increment,
    r.created_at, r.variant
  from public.rooms r join public.profiles p on p.id=r.host
  where r.settings ? 'lobby' and r.mode='standard' and r.variant <> 'bughouse'
    and r.status='waiting' and jsonb_array_length(r.members)=1
    and not (r.settings ? 'invitedFriend') and not (r.settings ? 'botAt')
    and r.updated_at >= now()-interval '45 seconds'
    and public.can_view_player_content(r.host);

create or replace function public.wait_for_human(p_room uuid) returns void
language sql security definer set search_path='' as $$
  update public.rooms
    set settings=settings-'botAt', updated_at=now(),
        revision=revision + case when settings ? 'botAt' then 1 else 0 end
    where id=p_room and host=auth.uid() and status='waiting' and mode='standard'
      and not (settings ? 'invitedFriend')
      and ((variant='chess' and state ? 'clock') or (settings ? 'lobby' and variant <> 'bughouse'))
      and (settings ? 'botAt' or updated_at < now()-interval '15 seconds')
$$;

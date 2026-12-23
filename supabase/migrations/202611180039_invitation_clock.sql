create or replace function public.friend_game_invitations() returns jsonb
language plpgsql stable security definer set search_path=public as $$
begin
 if auth.uid() is null then raise exception 'Sign in required.'; end if;
 return(select coalesce(jsonb_agg(row_to_json(invite)),'[]'::jsonb) from(
  select i.id,i.room_id,i.created_at,i.team,p.username,p.screen_name,r.mode,r.variant,r.name,
    coalesce((r.settings->>'timeControlSeconds')::integer,0) as time_control,
    coalesce((r.settings->>'incrementSeconds')::integer,0) as increment_seconds
  from public.friend_game_invites i join public.rooms r on r.id=i.room_id join public.profiles p on p.id=i.sender
  where i.recipient=auth.uid() and i.status='pending' and i.created_at>now()-interval '1 day'
    and (r.status='waiting' or (i.team is not null and r.status='playing'))
  order by i.created_at desc limit 10) invite);
end $$;

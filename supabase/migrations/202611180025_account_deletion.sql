-- Supabase Auth hard-deletes the user. Keep dependent cleanup in the same
-- transaction so a failed deletion cannot leave a half-deleted account.
alter table public.messages drop constraint messages_user_id_fkey,
  add foreign key (user_id) references public.profiles(id) on delete cascade;
alter table public.puzzle_messages drop constraint puzzle_messages_user_id_fkey,
  add foreign key (user_id) references public.profiles(id) on delete cascade;
alter table public.room_messages drop constraint room_messages_user_id_fkey,
  add foreign key (user_id) references public.profiles(id) on delete cascade;
alter table public.votes drop constraint votes_user_id_fkey,
  add foreign key (user_id) references public.profiles(id) on delete cascade;
alter table public.reports drop constraint reports_reporter_fkey,
  add foreign key (reporter) references public.profiles(id) on delete cascade;
alter table public.friend_game_invites
  drop constraint friend_game_invites_sender_fkey,
  drop constraint friend_game_invites_recipient_fkey,
  add foreign key (sender) references public.profiles(id) on delete cascade,
  add foreign key (recipient) references public.profiles(id) on delete cascade;
alter table public.rated_games
  drop constraint rated_games_white_fkey,
  drop constraint rated_games_black_fkey,
  add foreign key (white) references public.profiles(id) on delete cascade,
  add foreign key (black) references public.profiles(id) on delete cascade;
alter table public.throne_results
  drop constraint throne_results_white_fkey,
  drop constraint throne_results_black_fkey,
  add foreign key (white) references public.profiles(id) on delete cascade,
  add foreign key (black) references public.profiles(id) on delete cascade;
alter table public.throne_reigns drop constraint throne_reigns_user_id_fkey,
  add foreign key (user_id) references public.profiles(id) on delete cascade;
alter table public.chat_moderation_log
  drop constraint chat_moderation_log_moderator_fkey,
  drop constraint chat_moderation_log_target_user_fkey,
  add foreign key (moderator) references public.profiles(id) on delete cascade,
  add foreign key (target_user) references public.profiles(id) on delete cascade;

create function public.remove_deleted_player_from_rooms() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  player text := old.id::text;
  vars jsonb := jsonb_build_object('player', player);
begin
  -- Keep shared Vote Chess running when another player can take over.
  perform pg_advisory_xact_lock(20261118, 18);
  update public.rooms r
  set host = case when r.host = old.id then remaining.host else r.host end,
      members = remaining.members,
      revision = r.revision + 1,
      updated_at = now()
  from (
    select rooms.id,
      jsonb_agg(member order by position) as members,
      (array_agg(profiles.id order by position))[1] as host
    from public.rooms
    cross join lateral jsonb_array_elements(rooms.members) with ordinality as m(member, position)
    join public.profiles on profiles.id::text = member->>'id' and profiles.id <> old.id
    where rooms.mode = 'vote'
      and (rooms.host = old.id or rooms.members @> jsonb_build_array(jsonb_build_object('id', player)))
    group by rooms.id
  ) remaining
  where r.id = remaining.id;

  -- Private and head-to-head room histories can embed player IDs in state,
  -- settings, members or queues outside the database foreign keys.
  delete from public.rooms r where r.host = old.id or (
    r.mode <> 'vote' and (
      r.members @> jsonb_build_array(jsonb_build_object('id', player))
      or r.queue ? player
      or jsonb_path_exists(r.settings, '$.** ? (@ == $player)', vars)
      or jsonb_path_exists(r.state, '$.** ? (@ == $player)', vars)
    )
  );
  return old;
end $$;
revoke all on function public.remove_deleted_player_from_rooms() from public, anon, authenticated;
create trigger remove_deleted_player_from_rooms before delete on public.profiles
for each row execute function public.remove_deleted_player_from_rooms();

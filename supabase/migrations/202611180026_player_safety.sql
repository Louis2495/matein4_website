create table public.player_blocks (
  blocker uuid not null references public.profiles(id) on delete cascade,
  blocked uuid not null references public.profiles(id) on delete cascade,
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index player_blocks_blocked on public.player_blocks(blocked, blocker);
alter table public.player_blocks enable row level security;
revoke all on public.player_blocks from public, anon, authenticated;
grant select on public.player_blocks to authenticated;
create policy read_own_blocks on public.player_blocks for select to authenticated
  using (blocker = auth.uid());

create function public.players_have_block(p_first uuid, p_second uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.player_blocks
    where (blocker = p_first and blocked = p_second)
       or (blocker = p_second and blocked = p_first)
  );
$$;
revoke all on function public.players_have_block(uuid, uuid) from public, anon, authenticated;
grant execute on function public.players_have_block(uuid, uuid) to service_role;

create function public.can_view_player_content(p_player uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not public.players_have_block(auth.uid(), p_player);
$$;
revoke all on function public.can_view_player_content(uuid) from public, anon;
grant execute on function public.can_view_player_content(uuid) to authenticated;

create function public.set_player_block(p_player uuid, p_block boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or actor = p_player or p_player is null or p_block is null then
    raise exception 'Choose another player.';
  end if;

  perform pg_advisory_xact_lock(hashtext(least(actor, p_player)::text || greatest(actor, p_player)::text));
  if not p_block then
    delete from public.player_blocks where blocker = actor and blocked = p_player;
    return;
  end if;

  insert into public.player_blocks (blocker, blocked) values (actor, p_player)
  on conflict do nothing;

  delete from public.friendships
  where (sender = actor and recipient = p_player) or (sender = p_player and recipient = actor);
  delete from public.friend_game_invites
  where (sender = actor and recipient = p_player) or (sender = p_player and recipient = actor);
  delete from public.repertoire_shares
  where (sender = actor and recipient = p_player) or (sender = p_player and recipient = actor);
end $$;
revoke all on function public.set_player_block(uuid, boolean) from public, anon;
grant execute on function public.set_player_block(uuid, boolean) to authenticated;

create function public.reject_blocked_player_contact() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext(least(new.sender, new.recipient)::text || greatest(new.sender, new.recipient)::text));
  if public.players_have_block(new.sender, new.recipient) then
    raise exception 'This player is unavailable for contact.';
  end if;
  return new;
end $$;
revoke all on function public.reject_blocked_player_contact() from public, anon, authenticated;
create trigger reject_blocked_friend_request before insert or update on public.friendships
for each row execute function public.reject_blocked_player_contact();
create trigger reject_blocked_game_invite before insert on public.friend_game_invites
for each row execute function public.reject_blocked_player_contact();
create trigger reject_blocked_repertoire_share before insert on public.repertoire_shares
for each row execute function public.reject_blocked_player_contact();

-- Apply visibility to history loads and Supabase Realtime. The client also
-- immediately hides messages it already received before the block.
alter policy message_read on public.messages using (public.can_view_player_content(user_id));
alter policy puzzle_chat_read on public.puzzle_messages using (public.can_view_player_content(user_id));
alter policy room_chat_read on public.room_messages using (
  public.can_view_player_content(user_id)
  and exists (select 1 from public.rooms where id = room_id and mode = 'throne')
);

create table public.community_reports (
  id bigint generated always as identity primary key,
  reporter uuid not null references public.profiles(id) on delete cascade,
  target uuid not null references public.profiles(id) on delete cascade,
  source text not null check (source in ('global', 'room', 'puzzle', 'profile', 'repertoire')),
  item text not null,
  excerpt text not null,
  created_at timestamptz not null default now(),
  unique (reporter, source, item)
);
alter table public.community_reports enable row level security;
revoke all on public.community_reports from public, anon, authenticated;
grant select on public.community_reports to authenticated;
create policy read_community_reports on public.community_reports for select to authenticated
  using (public.is_site_admin() or public.is_chat_moderator());

create function public.report_community_content(p_source text, p_item text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  author uuid;
  content text;
begin
  if actor is null or not public.active_online_account(actor) then
    raise exception 'Sign in to report content.';
  end if;

  case p_source
    when 'global' then
      select user_id, body into author, content from public.messages where id = p_item::bigint;
    when 'room' then
      select m.user_id, m.body into author, content from public.room_messages m
      join public.rooms r on r.id = m.room_id and r.mode = 'throne'
      where m.id = p_item::bigint;
    when 'puzzle' then
      select user_id, body into author, content from public.puzzle_messages where id = p_item::bigint;
    when 'profile' then
      select id, concat_ws(E'\n', screen_name, bio) into author, content from public.profiles where id = p_item::uuid;
    when 'repertoire' then
      select sender, left(pgn, 600) into author, content from public.repertoire_shares
      where id = p_item::uuid and recipient = actor;
    else
      raise exception 'Unknown report type.';
  end case;

  if author is null or author = actor or not public.can_view_player_content(author) then
    raise exception 'This content is unavailable to report.';
  end if;
  insert into public.community_reports (reporter, target, source, item, excerpt)
  values (actor, author, p_source, p_item, content)
  on conflict (reporter, source, item) do nothing;
end $$;
revoke all on function public.report_community_content(text, text) from public, anon;
grant execute on function public.report_community_content(text, text) to authenticated;

create function public.filter_online_text() returns trigger
language plpgsql set search_path = '' as $$
declare content text;
begin
  if tg_table_name = 'profiles' then
    content := concat_ws(' ', new.screen_name, new.bio);
  else
    content := new.body;
  end if;
  if content ~* '\m(kill yourself|go die|white power|heil hitler|nigger|faggot)\M' then
    raise exception 'Please remove abusive language before posting.';
  end if;
  return new;
end $$;
revoke all on function public.filter_online_text() from public, anon, authenticated;
create trigger filter_profile_text before insert or update of screen_name, bio on public.profiles
for each row execute function public.filter_online_text();
create trigger filter_global_chat_text before insert on public.messages
for each row execute function public.filter_online_text();
create trigger filter_puzzle_chat_text before insert on public.puzzle_messages
for each row execute function public.filter_online_text();
create trigger filter_room_chat_text before insert on public.room_messages
for each row execute function public.filter_online_text();

create or replace function public.player_directory(p_query text default '', p_section text default 'everyone', p_page integer default 0)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  actor uuid := auth.uid();
  name_query text := '%' || left(trim(coalesce(p_query, '')), 100) || '%';
begin
  if actor is null or not public.active_online_account(actor) then
    raise exception 'Sign in to find players.';
  end if;

  return (
    select coalesce(jsonb_agg(to_jsonb(player) - 'last_interaction' order by
      player.online desc, player.last_interaction desc nulls last, player.rating desc, player.id), '[]'::jsonb)
    from (
      select p.id, p.username, p.screen_name, p.country, p.rating,
        coalesce(a.seen_at > now() - interval '150 seconds', false) as online,
        case when f.status = 'accepted' then 'friends' when f.recipient = actor then 'incoming'
          when f.sender = actor then 'outgoing' else 'none' end as relationship,
        case when p_section = 'friends' then greatest(f.created_at, activity.played_at, (
          select i.created_at
          from public.friend_game_invites i
          where least(i.sender, i.recipient) = least(actor, p.id)
            and greatest(i.sender, i.recipient) = greatest(actor, p.id)
          order by i.created_at desc limit 1
        )) end as last_interaction
      from public.profiles p
      left join public.friendships f on least(f.sender, f.recipient) = least(actor, p.id)
        and greatest(f.sender, f.recipient) = greatest(actor, p.id)
      left join public.account_activity a on a.user_id = p.id
      left join public.opponent_activity activity on p_section = 'friends'
        and activity.player_one = least(actor, p.id) and activity.player_two = greatest(actor, p.id)
      where p.id <> actor and public.active_online_account(p.id)
      and public.can_view_player_content(p.id)
        and (coalesce(p.screen_name, '') ilike name_query or p.username ilike name_query)
        and (p_section = 'everyone' or (p_section = 'friends' and f.status = 'accepted')
          or (p_section = 'requests' and f.status = 'pending' and f.recipient = actor))
      order by online desc, last_interaction desc nulls last, p.rating desc, p.id
      limit 50 offset greatest(0, least(coalesce(p_page, 0), 1000000)) * 50
    ) player
  );
end $$;

create or replace function public.repertoire_share_inbox() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(inbox) order by inbox.created_at, inbox.id), '[]'::jsonb)
  from (
    select s.id, s.sender as sender_id, s.pgn, s.created_at, p.username, p.screen_name
    from public.repertoire_shares s
    join public.profiles p on p.id = s.sender
    where s.recipient = auth.uid() and s.status = 'pending'
      and public.active_online_account(s.recipient)
    order by s.created_at, s.id
    limit 20
  ) inbox;
$$;

create function public.review_community_report(p_report bigint, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare report public.community_reports;
begin
  if not public.active_online_account(auth.uid())
     or not (public.is_site_admin() or public.is_chat_moderator()) then
    raise exception 'Moderator access required.' using errcode = '42501';
  end if;

  select * into report from public.community_reports where id = p_report for update;
  if not found then return; end if;
  if p_action = 'dismiss' then
    delete from public.community_reports where id = p_report;
    return;
  end if;
  if p_action is null or p_action not in ('remove', 'ban') then
    raise exception 'Unknown review action.';
  end if;

  if p_action = 'ban' then
    if exists (select 1 from public.site_owners where user_id = report.target)
       or exists (select 1 from public.site_admins where user_id = report.target) then
      raise exception 'This account cannot be suspended through the report queue.';
    end if;
    update public.profiles set banned = true where id = report.target;
  end if;

  case report.source
    when 'global' then delete from public.messages where id = report.item::bigint and user_id = report.target;
    when 'room' then delete from public.room_messages where id = report.item::bigint and user_id = report.target;
    when 'puzzle' then delete from public.puzzle_messages where id = report.item::bigint and user_id = report.target;
    when 'repertoire' then delete from public.repertoire_shares where id = report.item::uuid and sender = report.target;
    when 'profile' then
      update public.profiles set screen_name = '', bio = '', avatar = '' where id = report.target;
  end case;
  delete from public.community_reports where source = report.source and item = report.item;
end $$;
revoke all on function public.review_community_report(bigint, text) from public, anon;
grant execute on function public.review_community_report(bigint, text) to authenticated;

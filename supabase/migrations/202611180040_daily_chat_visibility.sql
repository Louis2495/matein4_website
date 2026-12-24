insert into public.navigation_tabs(tab, enabled) values ('puzzle_chat', false);

alter policy puzzle_chat_read on public.puzzle_messages using (
  (select (public.navigation_visibility()->>'puzzle_chat')::boolean)
  and public.can_view_player_content(user_id)
);

-- Preserve the original validation, moderation and throttling behind the switch.
alter function public.post_puzzle_message(text,text) rename to post_puzzle_message_internal;
revoke all on function public.post_puzzle_message_internal(text,text) from public, anon, authenticated;
create function public.post_puzzle_message(p_puzzle text,p_body text) returns public.puzzle_messages
language plpgsql security definer set search_path='' as $$
begin
  if (select enabled from public.navigation_tabs where tab='puzzle_chat') is not true then
    raise exception 'Daily puzzle chat is disabled.' using errcode='42501';
  end if;
  return public.post_puzzle_message_internal(p_puzzle,p_body);
end $$;
revoke all on function public.post_puzzle_message(text,text) from public,anon;
grant execute on function public.post_puzzle_message(text,text) to authenticated;

create table public.navigation_tabs (
  tab text primary key,
  enabled boolean not null default true
);
insert into public.navigation_tabs (tab) values
  ('home'), ('play'), ('variants'), ('analysis'), ('puzzles'), ('learn'),
  ('research'), ('library'), ('stats'), ('players');
insert into public.navigation_tabs values ('detective', false);
alter table public.navigation_tabs enable row level security;
revoke all on public.navigation_tabs from public, anon, authenticated;

create function public.navigation_visibility() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_object_agg(tab, enabled) from public.navigation_tabs;
$$;

create function public.set_navigation_tab(p_tab text, p_enabled boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_site_admin() is not true then
    raise exception 'Administrator access required.' using errcode = '42501';
  end if;
  update public.navigation_tabs set enabled = p_enabled where tab = p_tab;
  if not found then raise exception 'Unknown navigation tab'; end if;
  return public.navigation_visibility();
end;
$$;

revoke all on function public.navigation_visibility(), public.set_navigation_tab(text, boolean)
  from public, anon, authenticated;
grant execute on function public.navigation_visibility() to anon, authenticated;
grant execute on function public.set_navigation_tab(text, boolean) to authenticated;

-- Keep the existing RPC name for cached clients. Only owners receive filter emails.
create or replace function public.owner_site_analytics(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  last_day date := (now() at time zone 'UTC')::date;
  first_day date := last_day - (least(90, greatest(1, coalesce(p_days, 30))) - 1);
begin
  if public.is_site_admin() is not true then
    raise exception 'Administrator access required.' using errcode = '42501';
  end if;

  return (
    with excluded_accounts as (
      select user_id as id from public.site_owners where (select enabled from public.site_analytics_filter)
      union
      select account_id from public.site_analytics_exclusions
      where (select enabled from public.site_analytics_filter)
    ), excluded_sessions as (
      select distinct session_id from public.site_page_daily
      where account_id in (select id from excluded_accounts)
    ), traffic as (
      select * from public.site_page_daily
      where day between first_day and last_day
        and not exists (select 1 from excluded_sessions s where s.session_id = site_page_daily.session_id)
    ), session_pages as (
      select session_id, page, count(*) over (partition by session_id) as page_count
      from (select distinct session_id, page from traffic) as unique_pages
    ), page_totals as (
      select page, count(*) as sessions, count(*) filter (where page_count = 1) as solo
      from session_pages group by page
    ), daily_traffic as (
      select day, sum(views) views, count(distinct session_id) sessions from traffic group by day
    ), signups as (
      select (created_at at time zone 'UTC')::date as day, count(*) as total
      from auth.users where created_at >= (first_day::timestamp at time zone 'UTC')
        and id not in (select id from excluded_accounts) group by 1
    ), rated as (
      select (created_at at time zone 'UTC')::date as day, count(*) as total
      from public.rated_games where created_at >= (first_day::timestamp at time zone 'UTC')
        and white not in (select id from excluded_accounts)
        and black not in (select id from excluded_accounts) group by 1
    ), days as (
      select first_day + offset_day as day from generate_series(0, last_day - first_day) as series(offset_day)
    )
    select jsonb_build_object(
      'views', (select coalesce(sum(views), 0) from traffic),
      'sessions', (select count(distinct session_id) from traffic),
      'accounts', (select count(*) from auth.users where id not in (select id from excluded_accounts)),
      'days', (select jsonb_agg(jsonb_build_object('day', days.day, 'views', coalesce(t.views,0),
        'sessions', coalesce(t.sessions,0), 'signups', coalesce(s.total,0), 'ratedGames', coalesce(r.total,0)) order by days.day)
        from days left join daily_traffic t using (day) left join signups s using (day) left join rated r using (day)),
      'pageDays', (select coalesce(jsonb_agg(to_jsonb(d) order by day, page), '[]'::jsonb)
        from (select day, page, sum(views) as views, count(distinct session_id) as sessions
              from traffic group by day, page) d),
      'pages', (select coalesce(jsonb_agg(to_jsonb(top_pages) order by views desc, page), '[]'::jsonb)
        from (select * from (select page, sum(views) views from traffic group by page) totals join page_totals using(page)) top_pages)
    ) || case when public.is_site_owner() then jsonb_build_object(
      'filters', jsonb_build_object(
        'enabled', (select enabled from public.site_analytics_filter),
        'emails', (select coalesce(jsonb_agg(u.email order by u.email), '[]'::jsonb)
          from public.site_analytics_exclusions e join auth.users u on u.id = e.account_id)
      )
    ) else '{}'::jsonb end
  );
end;
$$;

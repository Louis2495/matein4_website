-- Keep coarse per-region counts under the same RLS, 100-view cap and 90-day
-- retention as the existing totals. Older clients omit the optional code.
alter table public.site_page_daily add column region_views jsonb not null default '{}'::jsonb;
drop function public.record_site_page(uuid, text, boolean);
create or replace function public.record_site_page(p_session uuid, p_page text, p_arizona boolean default false, p_region text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  region text := case when p_region ~ '^([A-Z]{2}|US-[A-Z]{2})$' then p_region end;
  az boolean := case when region is null or region = 'US' then coalesce(p_arizona,false) else region = 'US-AZ' end;
begin
  if az and region = 'US' then region := 'US-AZ'; end if;
  if p_session is null or p_page is null or p_page not in (
    'home','play','variants','analysis','puzzles','learn','research','library','stats','players','rankings','profile','signin','controls','community'
  ) then
    return;
  end if;

  insert into public.site_page_daily as traffic(day, session_id, page, account_id, arizona_views, region_views)
  values ((now() at time zone 'UTC')::date, p_session, p_page, auth.uid(), case when az then 1 else 0 end,
    case when region is null then '{}'::jsonb else jsonb_build_object(region,1) end)
  on conflict (day, session_id, page) do update set
    views = least(traffic.views + 1, 100),
    arizona_views = traffic.arizona_views + case when traffic.views < 100 then excluded.arizona_views else 0 end,
    region_views = case when traffic.views < 100 and region is not null
      then jsonb_set(traffic.region_views, array[region], to_jsonb(coalesce((traffic.region_views ->> region)::int,0)+1))
      else traffic.region_views end,
    account_id = coalesce(traffic.account_id, excluded.account_id)
  where traffic.views < 100 or (traffic.account_id is null and excluded.account_id is not null);
end;
$$;

revoke all on function public.record_site_page(uuid,text,boolean,text) from public;
grant execute on function public.record_site_page(uuid,text,boolean,text) to anon, authenticated;

create or replace function public.owner_site_analytics(p_days integer default 30, p_include_arizona boolean default true)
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
      select day, session_id, page, region_views,
        views - case when p_include_arizona then 0 else arizona_views end as views
      from public.site_page_daily
      where day between first_day and last_day
        and (p_include_arizona or views > arizona_views)
        and not exists (select 1 from excluded_sessions s where s.session_id = site_page_daily.session_id)
    ), locations as (
      select day, region.key as region, sum(region.value::int) as views
      from traffic cross join lateral jsonb_each_text(region_views) as region
      where p_include_arizona or region.key <> 'US-AZ'
      group by day, region.key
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
      'locations', (select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb) from locations l),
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

revoke all on function public.owner_site_analytics(integer,boolean) from public, anon;
grant execute on function public.owner_site_analytics(integer,boolean) to authenticated;

-- Private versioned sections. Only the authenticated owner can read them.
create table public.account_backups (
  owner_id uuid not null references auth.users(id) on delete cascade,
  section text not null check (section in ('repertoire','games','progress','personal','analysis','activeGame',
    'novachess-appearance-v2','novachess-presets-v2','novachess-special-dropping','novachess-special-chaos','novachess-special-random')),
  revision bigint not null,
  saved_at timestamptz not null default now(),
  data jsonb not null,
  primary key(owner_id,section,revision)
);
alter table public.account_backups enable row level security;
revoke all on public.account_backups from public, anon, authenticated;

create function public.read_account_backups(p_owner uuid, p_history boolean default false)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or auth.uid() <> p_owner then raise exception 'Sign in required'; end if;
  if p_history then
    return (select coalesce(jsonb_agg(jsonb_build_object('section',section,'revision',revision,'date',saved_at)
      order by saved_at desc),'[]') from public.account_backups where owner_id=p_owner);
  end if;
  return (select coalesce(jsonb_object_agg(section,jsonb_build_object('revision',revision,'data',data)),'{}')
    from (select distinct on (section) section,revision,data from public.account_backups
          where owner_id=p_owner order by section,revision desc) latest);
end $$;

create function public.save_account_backup(p_owner uuid,p_section text,p_revision bigint,
  p_data jsonb,p_restore bigint default null)
returns bigint language plpgsql security definer set search_path = '' as $$
declare current_version bigint;
begin
  if auth.uid() is null or auth.uid() <> p_owner then raise exception 'Sign in required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text||p_section,1035));
  select coalesce(max(revision),0) into current_version from public.account_backups
    where owner_id=p_owner and section=p_section;
  if p_revision is distinct from current_version then
    -- A successful response may have been lost while the device was offline.
    if p_restore is null and exists (select 1 from public.account_backups
      where owner_id=p_owner and section=p_section and revision=current_version and data=p_data)
      then return current_version; end if;
    return 0;
  end if;
  if p_restore is not null then
    select data into strict p_data from public.account_backups
      where owner_id=p_owner and section=p_section and revision=p_restore;
  end if;
  if jsonb_typeof(p_data) <> 'object' or p_data is null then raise exception 'Invalid backup'; end if;
  insert into public.account_backups(owner_id,section,revision,data)
    values(p_owner,p_section,current_version+1,p_data);
  -- Keep recent edits, plus one recovery point per day for the last week.
  delete from public.account_backups where owner_id=p_owner and section=p_section
    and revision <= current_version - 4 and revision not in (
      select max(revision) from public.account_backups where owner_id=p_owner and section=p_section
      and saved_at >= now()-interval '7 days' group by (saved_at at time zone 'UTC')::date
    );
  return current_version+1;
end $$;
revoke all on function public.read_account_backups(uuid,boolean),
 public.save_account_backup(uuid,text,bigint,jsonb,bigint) from public,anon;
grant execute on function public.read_account_backups(uuid,boolean),
 public.save_account_backup(uuid,text,bigint,jsonb,bigint) to authenticated;

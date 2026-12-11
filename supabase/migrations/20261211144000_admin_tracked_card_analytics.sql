-- Additive only. Existing tags, profile URLs and historical events are unchanged.
create table public.iq_tracked_cards (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles(id) on delete set null,
  source_kind text not null check (source_kind in ('order', 'gift')),
  source_id uuid not null,
  label text not null,
  created_at timestamptz not null default now(),
  unique (source_kind, source_id)
);
create table public.iq_tracked_taps (
  id bigint generated always as identity primary key,
  card_id uuid not null references public.iq_tracked_cards(id) on delete restrict,
  device text not null check (device in ('iPhone', 'Android', 'Other', 'Unknown')),
  occurred_at timestamptz not null default now()
);
create index iq_tracked_taps_time_idx on public.iq_tracked_taps (occurred_at);
create index iq_tracked_taps_card_idx on public.iq_tracked_taps (card_id);
alter table public.iq_tracked_cards enable row level security;
alter table public.iq_tracked_taps enable row level security;
revoke all on public.iq_tracked_cards, public.iq_tracked_taps from public, anon, authenticated;

create function public.issue_iq_tracked_card(p_kind text, p_source_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_profile uuid;
  v_label text;
  v_token uuid;
begin
  if p_kind = 'order' then
    select p.id, o.order_number into v_profile, v_label
    from public.paid_orders o join public.profiles p on p.id = o.profile_id and p.owner_id = o.owner_id
    where o.id = p_source_id and o.payment_status = 'paid'
      and o.fulfillment_status in ('unfulfilled','awaiting_profile','in_production') and p.status = 'published';
  elsif p_kind = 'gift' then
    select id, 'Gift card' into v_profile, v_label
    from public.profiles where id = p_source_id and owner_id is null and status = 'published';
  end if;
  if v_profile is null then return null; end if;
  insert into public.iq_tracked_cards (profile_id, source_kind, source_id, label)
    values (v_profile, p_kind, p_source_id, v_label)
    on conflict (source_kind, source_id) do nothing
    returning id into v_token;
  if v_token is null then
    select id into v_token from public.iq_tracked_cards
      where source_kind = p_kind and source_id = p_source_id and profile_id = v_profile;
  end if;
  return v_token;
end;
$$;

create function public.resolve_iq_tracked_card(p_token uuid) returns text
language sql stable security definer set search_path = '' as $$
  select p.slug from public.iq_tracked_cards c join public.profiles p on p.id = c.profile_id
  where c.id = p_token and p.status = 'published'
$$;

create function public.record_iq_tracked_tap(p_token uuid, p_device text) returns void
language sql security definer set search_path = '' as $$
  insert into public.iq_tracked_taps(card_id, device)
  select c.id, case when p_device in ('iPhone','Android','Other') then p_device else 'Unknown' end
  from public.iq_tracked_cards c join public.profiles p on p.id = c.profile_id
  where c.id = p_token and p.status = 'published'
$$;

create function public.get_iq_admin_engagement() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  start_day date := today - 29;
  window_start timestamptz := start_day::timestamp at time zone 'Asia/Kolkata';
  window_end timestamptz := (today + 1)::timestamp at time zone 'Asia/Kolkata';
  historical jsonb := '[]'::jsonb;
  result jsonb;
begin
  -- This table predates the checked-in schema on production and may be absent
  -- in a clean Preview sandbox. Do not create it or change its existing writes.
  if to_regclass('public.profile_analytics_events') is not null then
    execute 'select coalesce(jsonb_agg(row_to_json(v)), ''[]''::jsonb) from (
      select (occurred_at at time zone ''Asia/Kolkata'')::date as day, profile_id, count(*) as n
      from public.profile_analytics_events
      where event_type = ''profile_view'' and occurred_at >= $1 and occurred_at < $2
      group by 1, 2
    ) v' into historical using window_start, window_end;
  end if;
  with views as (
    select * from jsonb_to_recordset(historical) as v(day date, profile_id uuid, n bigint)
  ), daily_views as (
    select day, sum(n) n from views group by day
  ), tracked as (
    select (occurred_at at time zone 'Asia/Kolkata')::date as day, card_id, device
    from public.iq_tracked_taps where occurred_at >= window_start and occurred_at < window_end
  ), daily_taps as (
    select day, count(*) n from tracked group by day
  ), days as (
    select start_day + i as day from generate_series(0,29) i
  ), ranked_cards as (
    select c.id, coalesce(nullif(p.full_name,''),p.slug,'Former profile') as name, c.label, count(*) as count
    from tracked t join public.iq_tracked_cards c on c.id = t.card_id left join public.profiles p on p.id = c.profile_id
    group by c.id, p.id order by count desc, name, c.id limit 10
  ), ranked_profiles as (
    select p.id, coalesce(nullif(p.full_name,''),p.slug) as name, sum(v.n) as count
    from views v join public.profiles p on p.id = v.profile_id
    group by p.id order by count desc, name, p.id limit 10
  ), devices as (
    select device, count(*) as count from tracked group by device
  )
  select jsonb_build_object(
    'viewsAvailable', to_regclass('public.profile_analytics_events') is not null,
    'daily', (select jsonb_agg(jsonb_build_object('day', d.day, 'views', coalesce(v.n,0), 'taps', coalesce(t.n,0)) order by d.day) from days d left join daily_views v using(day) left join daily_taps t using(day)),
    'cards', (select coalesce(jsonb_agg(to_jsonb(c) order by c.count desc, c.name, c.id),'[]'::jsonb) from ranked_cards c),
    'profiles', (select coalesce(jsonb_agg(to_jsonb(p) order by p.count desc, p.name, p.id),'[]'::jsonb) from ranked_profiles p),
    'devices', (select coalesce(jsonb_object_agg(device,count),'{}'::jsonb) from devices)
  ) into result;
  return result;
end;
$$;

revoke all on function public.issue_iq_tracked_card(text,uuid), public.resolve_iq_tracked_card(uuid), public.record_iq_tracked_tap(uuid,text), public.get_iq_admin_engagement() from public, anon, authenticated;
grant execute on function public.issue_iq_tracked_card(text,uuid), public.resolve_iq_tracked_card(uuid), public.record_iq_tracked_tap(uuid,text), public.get_iq_admin_engagement() to service_role;

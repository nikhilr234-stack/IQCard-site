-- Keep retired links and the analytics that reference them. Only current links
-- are visible to public profiles and the owner editor; no FK or row is removed.
alter table public.profile_links
  add column if not exists archived_at timestamptz;

create index if not exists profile_links_current_profile_sort_idx
  on public.profile_links(profile_id, sort_order) where archived_at is null;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'profile_links' and policyname = 'select current profile links'
  ) then
    create policy "select current profile links" on public.profile_links
      as restrictive for select to anon, authenticated
      using (archived_at is null);
  end if;
end;
$$;

create or replace function public.replace_own_profile_links(p_links jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner_id uuid := auth.uid();
  v_profile_id uuid;
  v_link_ids uuid[];
begin
  if v_owner_id is null then
    raise sqlstate '42501' using message = 'Authentication required';
  end if;

  if p_links is null
    or pg_catalog.jsonb_typeof(p_links) <> 'array'
    or pg_catalog.jsonb_array_length(p_links) > 12
    or exists (
      select 1
      from pg_catalog.jsonb_array_elements(p_links) as link(value)
      where pg_catalog.jsonb_typeof(link.value) <> 'object'
        or not public.is_valid_profile_link(link.value->>'label', link.value->>'url')
    ) then
    raise sqlstate '22023' using message = 'Invalid links';
  end if;

  select profiles.id
  into strict v_profile_id
  from public.profiles
  where profiles.owner_id = v_owner_id
  for update;

  -- Match exact label and URL by occurrence. A rename keeps the old link
  -- version in the archive, while reordered links retain their IDs.
  with incoming as (
    select link.ordinality, link.value->>'label' as label, link.value->>'url' as url,
      row_number() over (partition by link.value->>'label', link.value->>'url' order by link.ordinality) as occurrence
    from pg_catalog.jsonb_array_elements(p_links) with ordinality as link(value, ordinality)
  ), existing as (
    select links.id, links.label, links.url,
      row_number() over (partition by links.label, links.url order by links.sort_order, links.id) as occurrence
    from public.profile_links as links where links.profile_id = v_profile_id and links.archived_at is null
  )
  select coalesce(pg_catalog.array_agg(existing.id order by incoming.ordinality), array[]::uuid[])
    into v_link_ids
  from incoming left join existing using (label, url, occurrence);

  update public.profile_links as links
  set archived_at = pg_catalog.now()
  where links.profile_id = v_profile_id
    and links.archived_at is null
    and not exists (select 1 from pg_catalog.unnest(v_link_ids) as retained(id) where retained.id = links.id);

  update public.profile_links as links
  set sort_order = (link.ordinality - 1)::integer
  from pg_catalog.jsonb_array_elements(p_links) with ordinality as link(value, ordinality)
  where links.profile_id = v_profile_id
    and links.id = v_link_ids[link.ordinality::integer]
    and links.archived_at is null
    and links.sort_order is distinct from (link.ordinality - 1)::integer;

  insert into public.profile_links (profile_id, label, url, sort_order)
  select v_profile_id, link.value->>'label', link.value->>'url', (link.ordinality - 1)::integer
  from pg_catalog.jsonb_array_elements(p_links) with ordinality as link(value, ordinality)
  where v_link_ids[link.ordinality::integer] is null;
end;
$$;

revoke all on function public.replace_own_profile_links(jsonb) from public, anon, service_role;
grant execute on function public.replace_own_profile_links(jsonb) to authenticated;

-- Publication and onboarding run as database-owner functions, so they must
-- explicitly ignore archived rows rather than relying on client policies.
CREATE OR REPLACE FUNCTION public.assert_own_onboarding_prerequisites(p_owner_id uuid, p_target_step text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_profile public.profiles%rowtype;
begin
  select profiles.*
  into strict v_profile
  from public.profiles
  where profiles.owner_id = p_owner_id
  for update;

  if p_target_step in ('identity', 'contact', 'content', 'address', 'preview', 'publish')
    and pg_catalog.cardinality(pg_catalog.regexp_split_to_array(pg_catalog.btrim(v_profile.full_name), '[[:space:]]+')) < 2 then
    raise sqlstate 'P0001' using message = 'Complete your identity first';
  end if;

  if p_target_step in ('contact', 'content', 'address', 'preview', 'publish')
    and (
      (v_profile.email <> '' and v_profile.email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')
      or (v_profile.phone <> '' and (v_profile.phone !~ '^[+0-9][0-9[:space:]().-]+$' or pg_catalog.length(pg_catalog.regexp_replace(v_profile.phone, '[^0-9]', '', 'g')) not between 7 and 15))
      or (v_profile.whatsapp <> '' and (v_profile.whatsapp !~ '^[+0-9][0-9[:space:]().-]+$' or pg_catalog.length(pg_catalog.regexp_replace(v_profile.whatsapp, '[^0-9]', '', 'g')) not between 7 and 15))
      or pg_catalog.length(v_profile.location) > 120
    ) then
    raise sqlstate 'P0001' using message = 'Complete your contact details first';
  end if;

  if p_target_step in ('content', 'address', 'preview', 'publish') and exists (
    select 1
    from public.profile_links
    where profile_links.profile_id = v_profile.id and profile_links.archived_at is null
      and (
        pg_catalog.length(pg_catalog.btrim(profile_links.label)) not between 1 and 60
        or pg_catalog.btrim(profile_links.url) !~* '^(https:|mailto:|tel:)'
      )
  ) then
    raise sqlstate 'P0001' using message = 'Complete your profile links first';
  end if;

  if p_target_step in ('address', 'preview', 'publish')
    and (v_profile.slug in ('admin', 'api', 'auth', 'dashboard', 'login', 'iq', 'register', 'onboarding', 'customize')
      or v_profile.slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$') then
    raise sqlstate 'P0001' using message = 'Complete your public profile URL first';
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.assert_profile_publication_prerequisites(p_profile public.profiles, p_target_step text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_normalized_name text := pg_catalog.regexp_replace(pg_catalog.btrim(coalesce(p_profile.full_name, '')), '\s+', ' ', 'g');
  v_name_parts text[];
begin
  v_name_parts := pg_catalog.regexp_split_to_array(v_normalized_name, ' ');
  if p_target_step in ('identity', 'contact', 'content', 'address', 'preview', 'publish') and (
    pg_catalog.cardinality(v_name_parts) < 2
    or pg_catalog.length(v_name_parts[1]) > 80
    or pg_catalog.length(pg_catalog.array_to_string(v_name_parts[2:pg_catalog.array_length(v_name_parts, 1)], ' ')) > 80
    or pg_catalog.lower(v_normalized_name) = 'your name'
  ) then
    raise sqlstate 'P0001' using message = 'Complete your identity first';
  end if;

  if p_target_step in ('contact', 'content', 'address', 'preview', 'publish') and (
    (p_profile.email <> '' and p_profile.email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
    or (p_profile.phone <> '' and (p_profile.phone !~ '^[+0-9][0-9[:space:]().-]+$' or pg_catalog.length(pg_catalog.regexp_replace(p_profile.phone, '[^0-9]', '', 'g')) not between 7 and 15))
    or (p_profile.whatsapp <> '' and (p_profile.whatsapp !~ '^[+0-9][0-9[:space:]().-]+$' or pg_catalog.length(pg_catalog.regexp_replace(p_profile.whatsapp, '[^0-9]', '', 'g')) not between 7 and 15))
    or pg_catalog.length(p_profile.location) > 120
  ) then
    raise sqlstate 'P0001' using message = 'Complete your contact details first';
  end if;

  if p_target_step in ('content', 'address', 'preview', 'publish') and (
    pg_catalog.length(p_profile.headline) > 120
    or pg_catalog.length(p_profile.bio) > 500
  ) then
    raise sqlstate 'P0001' using message = 'Complete your profile content first';
  end if;

  if p_target_step in ('content', 'address', 'preview', 'publish') and (
    (select pg_catalog.count(*) from public.profile_links where profile_links.profile_id = p_profile.id and profile_links.archived_at is null) > 12
    or exists (
      select 1 from public.profile_links
      where profile_links.profile_id = p_profile.id and profile_links.archived_at is null
        and not public.is_valid_profile_link(profile_links.label, profile_links.url)
    )
    or exists (
      select 1
      from (
        select profile_links.sort_order,
          pg_catalog.row_number() over (order by profile_links.sort_order, profile_links.id) - 1 as expected_order
        from public.profile_links
        where profile_links.profile_id = p_profile.id and profile_links.archived_at is null
      ) as ordered_links
      where ordered_links.sort_order <> ordered_links.expected_order
    )
  ) then
    raise sqlstate 'P0001' using message = 'Complete your profile links first';
  end if;

  if p_target_step in ('address', 'preview', 'publish') and (
    p_profile.slug in ('admin', 'api', 'auth', 'dashboard', 'login', 'iq', 'register', 'onboarding', 'customize')
    or p_profile.slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
  ) then
    raise sqlstate 'P0001' using message = 'Complete your public profile URL first';
  end if;
end;
$function$;

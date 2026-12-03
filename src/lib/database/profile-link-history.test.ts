import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const original = readFileSync('supabase/migrations/20261002053204_digital_profile_unified_save.sql', 'utf8')
const migrationName = 'supabase/migrations/20261203164800_archive_retired_profile_links.sql'
const owner = '00000000-0000-4000-8000-000000000001'
const profile = '00000000-0000-4000-8000-000000000002'
const linkOne = '00000000-0000-4000-8000-000000000003'
const linkTwo = '00000000-0000-4000-8000-000000000004'
const linkA = { label: 'Portfolio', url: 'https://example.com/work' }
const linkB = { label: 'Social', url: 'https://example.com/social' }

function originalFunction(name: string) {
  const start = original.indexOf('create or replace function public.' + name + '(')
  const end = original.indexOf('$$;', start)
  if (start === -1 || end === -1) throw new Error('Missing production function: ' + name)
  return original.slice(start, end + 3)
}

describe('saving a profile with recorded link clicks', () => {
  let db: PGlite

  beforeEach(async () => {
    db = new PGlite()
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role;
      grant usage on schema public to anon, authenticated;

      create schema auth;
      create function auth.uid() returns uuid language sql stable
        as $$ select nullif(current_setting('app.test_owner',true),'')::uuid $$;
      create table public.profiles (
        id uuid primary key, owner_id uuid unique, status text, slug text not null default 'ada', full_name text, headline text, tagline text, bio text,
        phone text, email text, whatsapp text, location text, public_email_visible boolean, phone_visible boolean,
        whatsapp_visible boolean, location_visible boolean
      );
      create table public.profile_links (
        id uuid primary key default gen_random_uuid(), profile_id uuid references public.profiles(id),
        label text not null,url text not null,sort_order int not null
      );
      alter table public.profile_links enable row level security;
      grant select on public.profile_links to anon, authenticated;
      create policy test_public_profile_links on public.profile_links for select to anon, authenticated using (true);
      create table public.profile_analytics_events (
        id uuid primary key default gen_random_uuid(), profile_id uuid not null references public.profiles(id) on delete cascade,
        event_type text not null, profile_link_id uuid references public.profile_links(id) on delete set null,
        visitor_hash text, occurred_day date not null default current_date,
        constraint profile_analytics_events_check check ((event_type = 'link_click') = (profile_link_id is not null))
      );
      create unique index profile_analytics_events_daily_visitor_unique on public.profile_analytics_events
        (profile_id,event_type,coalesce(profile_link_id,'00000000-0000-0000-0000-000000000000'::uuid),visitor_hash,occurred_day)
        where visitor_hash is not null;
      create table public.profile_presentations (owner_id uuid primary key,draft jsonb,published jsonb);
      create function public.is_valid_profile_link(label text, url text) returns boolean language sql immutable
        as $$ select coalesce(length(label)>0 and url like 'https://%',false) $$;
      create function public.save_own_profile_presentation(p_draft jsonb) returns void language sql
        as $$ insert into public.profile_presentations values (auth.uid(),p_draft,null)
          on conflict (owner_id) do update set draft=excluded.draft $$;
      create function public.publish_own_profile_presentation() returns void language sql
        as $$ update public.profile_presentations set published=draft where owner_id=auth.uid() $$;
      ${originalFunction('replace_own_profile_links')}
      ${originalFunction('save_own_digital_profile')}
    `)
    await db.query("select set_config('app.test_owner', $1, false)", [owner])
    await db.query("insert into public.profiles(id, owner_id, status, full_name) values ($1,$2,'published','Ada Example')", [profile, owner])
    await db.query('insert into public.profile_links values ($1,$2,$3,$4,0),($5,$2,$6,$7,1)', [linkOne, profile, linkA.label, linkA.url, linkTwo, linkB.label, linkB.url])
    await db.query("insert into public.profile_analytics_events(profile_id,event_type,profile_link_id,visitor_hash) values ($1,'link_click',$2,repeat('a',64)),($1,'link_click',$3,repeat('a',64))", [profile, linkOne, linkTwo])
  })

  afterEach(async () => { await db.close() })

  const details = {
    full_name: 'Ada Example', headline: 'Designer', tagline: '', bio: '', email: 'ada@example.com',
    phone: '', whatsapp: '', location: '', public_email_visible: false, phone_visible: false,
    whatsapp_visible: false, location_visible: false,
  }

  async function save(links: Array<{ label: string; url: string }>) {
    return db.query('select public.save_own_digital_profile($1::jsonb,$2::jsonb,$3::jsonb) as live', [
      JSON.stringify(details), JSON.stringify(links), JSON.stringify({ design: { background: { color: '#456CAA' } } }),
    ])
  }

  it('reproduces the original save failure on the analytics check constraint', async () => {
    await expect(save([linkA, linkB])).rejects.toMatchObject({ code: '23514', constraint: 'profile_analytics_events_check' })
  })

  it('saves profile colors without changing IDs or losing analytics for unchanged links', async () => {
    await db.exec(readFileSync(migrationName, 'utf8'))
    const result = await save([linkA, linkB])
    expect(result.rows).toEqual([{ live: true }])
    expect((await db.query("select id from public.profile_links order by sort_order")).rows).toEqual([{ id: linkOne }, { id: linkTwo }])
    expect((await db.query("select published->'design'->'background'->>'color' as color from public.profile_presentations")).rows).toEqual([{ color: '#456CAA' }])
  })

  it('archives removed links, keeps their click history and hides them from customer reads', async () => {
    await db.exec(readFileSync(migrationName, 'utf8'))
    await expect(save([])).resolves.toMatchObject({ rows: [{ live: true }] })
    expect((await db.query('select id, archived_at is not null as archived from public.profile_links order by id')).rows).toEqual([{ id: linkOne, archived: true }, { id: linkTwo, archived: true }])
    expect((await db.query('select profile_link_id from public.profile_analytics_events order by profile_link_id')).rows).toEqual([{ profile_link_id: linkOne }, { profile_link_id: linkTwo }])
    await db.exec('set role anon')
    expect((await db.query('select id from public.profile_links')).rows).toEqual([])
    await db.exec('reset role; set role authenticated')
    expect((await db.query('select id from public.profile_links')).rows).toEqual([])
    await db.exec('reset role')
  })

  it('does not count or validate archived links when publishing a profile', async () => {
    await db.exec(readFileSync(migrationName, 'utf8'))
    await save([linkA])
    await db.query("insert into public.profile_links(profile_id,label,url,sort_order,archived_at) select $1,'','old link',i,now() from generate_series(1,13) i", [profile])
    await expect(db.query("select public.assert_profile_publication_prerequisites(p, 'publish') from public.profiles p where p.id=$1", [profile])).resolves.toBeDefined()
    await expect(db.query("select public.assert_own_onboarding_prerequisites($1, 'publish')", [owner])).resolves.toBeDefined()
  })

  it('keeps unchanged IDs, the old version of a renamed link, and only the new live link order', async () => {
    await db.exec(readFileSync(migrationName, 'utf8'))
    await save([{ ...linkB, label: 'New social label' }, linkA])
    expect((await db.query('select id,label from public.profile_links where archived_at is not null')).rows).toEqual([{ id: linkTwo, label: linkB.label }])
    const active = (await db.query('select id,label from public.profile_links where archived_at is null order by sort_order')).rows
    expect(active).toMatchObject([{ label: 'New social label' }, { id: linkOne, label: linkA.label }])
    expect(active[0]).not.toMatchObject({ id: linkTwo })
  })
})

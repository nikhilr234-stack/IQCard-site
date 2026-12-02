import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const db = new PGlite()
const migration = await readFile(new URL('../supabase/migrations/20261202070036_create_owned_card_inventory_and_profile_guards.sql', import.meta.url), 'utf8')
const repair = await readFile(new URL('../supabase/migrations/20261202090000_repair_owned_card_collection_security_and_gifts.sql', import.meta.url), 'utf8')
await db.exec(`
  create role anon;
  create role authenticated;
  create role service_role bypassrls;
  create schema auth;
  create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table public.user_accounts(id uuid primary key, email text, role text);
  create table public.profiles(id uuid primary key, owner_id uuid, slug text, status text not null);
  create table public.registration_intents(
    id uuid primary key, token_hash text unique, email text not null, owner_id uuid,
    design_id text not null, design_payload jsonb not null, first_name text not null default 'Guest',
    last_name text not null default 'User', expires_at timestamptz not null default now() + interval '1 day',
    status text not null, created_at timestamptz not null default now(), claimed_at timestamptz
  );
  create table public.checkout_handoffs(
    token text primary key, owner_id uuid, design_id text not null, payload jsonb not null,
    created_at timestamptz not null default now(), claimed_at timestamptz
  );
  create table public.paid_orders(
    id uuid primary key, owner_id uuid not null, profile_id uuid, design_id text not null,
    card_snapshot jsonb not null, payment_status text not null, fulfillment_status text not null
  );
  create table public.profile_gift_claims(
    profile_id uuid primary key, recipient_email text, status text not null,
    claimed_by uuid, claimed_at timestamptz, created_at timestamptz not null default now()
  );
  insert into public.user_accounts(id,email,role) values
    ('11111111-1111-4111-8111-111111111111','owner@example.test','client');
  insert into public.profiles(id,owner_id,slug,status) values
    ('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','owner','published'),
    ('33333333-3333-4333-8333-333333333333',null,'gift-recipient','published');
  insert into public.registration_intents(id,token_hash,email,owner_id,design_id,design_payload,status,claimed_at)
    values ('44444444-4444-4444-8444-444444444444',repeat('a',64),'owner@example.test','11111111-1111-4111-8111-111111111111','IQD-ABC123','{"configuration":{"material":"Walnut"}}','claimed',now());
  insert into public.checkout_handoffs(token,owner_id,design_id,payload,claimed_at)
    values ('legacy-token','11111111-1111-4111-8111-111111111111','IQD-DEF456','{"configuration":{"material":"Graphite"}}',now());
  insert into public.paid_orders(id,owner_id,profile_id,design_id,card_snapshot,payment_status,fulfillment_status)
    values ('55555555-5555-4555-8555-555555555555','11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','IQD-ABC123','{"configuration":{"material":"Walnut","core":"black","identity":{"name":"Owner"}}}','paid','delivered');
  insert into public.profile_gift_claims(profile_id,recipient_email,status)
    values ('33333333-3333-4333-8333-333333333333','gift@example.test','unclaimed');
`)

await db.exec(migration)
await db.exec(repair)

const saved = await db.query("select design_id from public.saved_card_designs where owner_id='11111111-1111-4111-8111-111111111111' order by design_id")
assert.deepEqual(saved.rows.map(row => row.design_id), ['IQD-ABC123', 'IQD-DEF456'])
assert.equal((await db.query('select count(*)::int as n from public.physical_cards')).rows[0].n, 1)

// A newly claimed gift becomes inventory; its already-approved profile remains published.
await db.exec(`update public.profiles set owner_id='11111111-1111-4111-8111-111111111111' where id='33333333-3333-4333-8333-333333333333'; update public.profile_gift_claims set status='claimed', claimed_by='11111111-1111-4111-8111-111111111111', claimed_at=now() where profile_id='33333333-3333-4333-8333-333333333333';`)
assert.equal((await db.query("select count(*)::int as n from public.physical_cards where acquisition_type='gifted'")).rows[0].n, 1)
assert.equal((await db.query("select status from public.profiles where id='33333333-3333-4333-8333-333333333333'")).rows[0].status, 'published')

// An additional paid order creates a second physical card and later fulfillment updates do not duplicate it.
await db.exec(`insert into public.paid_orders(id,owner_id,design_id,card_snapshot,payment_status,fulfillment_status) values ('66666666-6666-4666-8666-666666666666','11111111-1111-4111-8111-111111111111','IQD-DEF456','{"configuration":{"material":"Graphite","core":"white","identity":{"name":"Second"}}}','paid','unfulfilled');`)
await db.exec(`update public.paid_orders set fulfillment_status='shipped' where id='66666666-6666-4666-8666-666666666666';`)
assert.equal((await db.query("select count(*)::int as n from public.physical_cards where owner_id='11111111-1111-4111-8111-111111111111'")).rows[0].n, 3)
assert.equal((await db.query("select fulfillment_status from public.physical_cards where order_id='66666666-6666-4666-8666-666666666666'")).rows[0].fulfillment_status, 'shipped')

// The replacement claim function preserves a new email-link design in the collection.
await db.exec(`insert into public.registration_intents(id,token_hash,email,owner_id,design_id,design_payload,status) values ('77777777-7777-4777-8777-777777777777',repeat('b',64),'owner@example.test',null,'IQD-GHI789','{"configuration":{"material":"Concrete"}}','pending');`)
const claim = await db.query("select * from public.claim_registration_intent($1,$2,$3)", ['b'.repeat(64), '11111111-1111-4111-8111-111111111111', 'owner@example.test'])
assert.equal(claim.rows[0].status, 'claimed')
assert.equal((await db.query("select count(*)::int as n from public.saved_card_designs where owner_id='11111111-1111-4111-8111-111111111111' and design_id='IQD-GHI789'")).rows[0].n, 1)

assert.equal((await db.query("select has_table_privilege('anon','public.saved_card_designs','select') as ok")).rows[0].ok, false)
assert.equal((await db.query("select count(*)::int as n from pg_policies where schemaname='public' and tablename in ('saved_card_designs','physical_cards')")).rows[0].n, 2)
console.log('PASS: saved-design backfill, paid-card backfill, gifted-card tracking, repeated purchases, fulfillment sync, profile approval preservation, and anonymous read denial.')
await db.close()

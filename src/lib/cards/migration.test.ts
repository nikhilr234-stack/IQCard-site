import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const migration = readFileSync(resolve(process.cwd(), 'supabase/migrations/20261202070036_create_owned_card_inventory_and_profile_guards.sql'), 'utf8')
const repair = readFileSync(resolve(process.cwd(), 'supabase/migrations/20261202090000_repair_owned_card_collection_security_and_gifts.sql'), 'utf8')

describe('owned card inventory migration', () => {
  it('stores multiple designs and physical cards per owner with owner-scoped read policies', () => {
    expect(migration).toContain('create table if not exists public.saved_card_designs')
    expect(migration).toContain('unique (owner_id, design_id)')
    expect(migration).toContain('create table if not exists public.physical_cards')
    expect(migration).toContain('physical_cards_owner_created_idx')
    expect(migration).toContain('using (owner_id = (select auth.uid()))')
    expect(migration).toContain('grant all on public.saved_card_designs, public.physical_cards to service_role')
  })

  it('copies existing claimed designs and paid orders into the new tables', () => {
    expect(migration).toContain('from public.registration_intents')
    expect(migration).toContain('from public.checkout_handoffs')
    expect(migration).toContain('from public.paid_orders o')
    expect(migration).toContain("where o.payment_status = 'paid'")
  })

  it('tracks paid and gifted cards without changing profile approval or content', () => {
    expect(migration).toContain('sync_paid_order_physical_card')
    expect(migration).toContain('sync_gift_claim_physical_card')
    expect(migration).toContain("new.status = 'claimed'")
    expect(migration).not.toMatch(/update\s+public\.profiles\s+set\s+status/i)
    expect(migration).not.toMatch(/update\s+public\.profiles\s+set\s+slug/i)
  })

  it('preserves newly claimed email-link designs in the owned collection', () => {
    expect(migration).toContain('create or replace function public.claim_registration_intent')
    expect(migration).toContain('insert into public.saved_card_designs(owner_id, design_id, payload)')
    expect(migration).toContain("grant execute on function public.claim_registration_intent(text, uuid, text) to service_role")
  })

  it('repairs a table-only Preview migration with owner policies and gift-claim inventory', () => {
    expect(repair).toContain('owners read their saved card designs')
    expect(repair).toContain('owners read their physical cards')
    expect(repair).toContain('sync_gift_claim_physical_card')
    expect(repair).toContain('insert into public.saved_card_designs(owner_id, design_id, payload)')
  })
})

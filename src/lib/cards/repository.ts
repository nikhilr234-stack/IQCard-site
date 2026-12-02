import { createAdminClient } from '@/lib/supabase/admin'
import { canonicalizeCardPayload } from '@/lib/customizer/card-configuration'

export type SavedCardDesign = {
  design_id: string
  payload: Record<string, unknown>
  created_at?: string
  updated_at?: string
}

export type PhysicalCard = {
  id: string
  profile_id: string | null
  order_id: string | null
  design_id: string | null
  acquisition_type: 'gifted' | 'purchased'
  material: string | null
  core: string | null
  printed_name: string | null
  card_configuration: Record<string, unknown>
  card_snapshot: Record<string, unknown>
  fulfillment_status: string
  created_at: string
}

const isMissingCollectionTable = (error: { code?: string } | null) => error?.code === '42P01' || error?.code === 'PGRST205'

export async function listSavedCardDesigns(ownerId: string): Promise<SavedCardDesign[]> {
  const client = createAdminClient()
  const { data, error } = await client.from('saved_card_designs')
    .select('design_id,payload,created_at,updated_at')
    .eq('owner_id', ownerId)
    .order('updated_at', { ascending: false })
  if (!error) return (data ?? []) as SavedCardDesign[]
  if (!isMissingCollectionTable(error)) throw new Error('Unable to load your saved cards')

  // Safe read fallback during the additive migration rollout.
  const [registrations, handoffs] = await Promise.all([
    client.from('registration_intents').select('design_id,design_payload,created_at,claimed_at')
      .eq('owner_id', ownerId).eq('status', 'claimed').order('claimed_at', { ascending: false }),
    client.from('checkout_handoffs').select('design_id,payload,created_at,claimed_at')
      .eq('owner_id', ownerId).not('claimed_at', 'is', null).order('claimed_at', { ascending: false }),
  ])
  if (registrations.error || handoffs.error) throw new Error('Unable to load your saved cards')
  const byDesign = new Map<string, SavedCardDesign>()
  for (const row of registrations.data ?? []) byDesign.set(row.design_id, { design_id: row.design_id, payload: row.design_payload, created_at: row.created_at, updated_at: row.claimed_at ?? row.created_at })
  for (const row of handoffs.data ?? []) if (!byDesign.has(row.design_id)) byDesign.set(row.design_id, { design_id: row.design_id, payload: row.payload, created_at: row.created_at, updated_at: row.claimed_at ?? row.created_at })
  return [...byDesign.values()].sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? ''))
}

export async function getSavedCardDesign(ownerId: string, designId: string): Promise<SavedCardDesign | null> {
  const client = createAdminClient()
  const { data, error } = await client.from('saved_card_designs')
    .select('design_id,payload,created_at,updated_at')
    .eq('owner_id', ownerId).eq('design_id', designId).maybeSingle()
  if (!error) return data as SavedCardDesign | null
  if (!isMissingCollectionTable(error)) throw new Error('Unable to load your saved card')

  const [{ data: registration, error: registrationError }, { data: handoff, error: handoffError }] = await Promise.all([
    client.from('registration_intents').select('design_id,design_payload,created_at,claimed_at')
      .eq('owner_id', ownerId).eq('design_id', designId).eq('status', 'claimed').order('claimed_at', { ascending: false }).limit(1).maybeSingle(),
    client.from('checkout_handoffs').select('design_id,payload,created_at,claimed_at')
      .eq('owner_id', ownerId).eq('design_id', designId).not('claimed_at', 'is', null).order('claimed_at', { ascending: false }).limit(1).maybeSingle(),
  ])
  if (registrationError || handoffError) throw new Error('Unable to load your saved card')
  if (registration) return { design_id: registration.design_id, payload: registration.design_payload, created_at: registration.created_at, updated_at: registration.claimed_at ?? registration.created_at }
  return handoff ? { design_id: handoff.design_id, payload: handoff.payload, created_at: handoff.created_at, updated_at: handoff.claimed_at ?? handoff.created_at } : null
}

export async function saveOwnedCardDesign(ownerId: string, designId: string, payload: unknown): Promise<SavedCardDesign> {
  if (!/^IQD-[A-Za-z0-9]{6,32}$/.test(designId)) throw new Error('This card design ID is invalid.')
  const canonical = canonicalizeCardPayload(payload)
  if (!canonical) throw new Error('This card design is incomplete. Reopen it in the Atelier and save again.')
  const now = new Date().toISOString()
  const { data, error } = await createAdminClient().from('saved_card_designs').upsert({
    owner_id: ownerId,
    design_id: designId,
    payload: canonical,
    updated_at: now,
  }, { onConflict: 'owner_id,design_id' }).select('design_id,payload,created_at,updated_at').single()
  if (error || !data) throw new Error('Unable to save this card to your account.')
  return data as SavedCardDesign
}

export async function listPhysicalCards(ownerId: string): Promise<PhysicalCard[]> {
  const { data, error } = await createAdminClient().from('physical_cards')
    .select('id,profile_id,order_id,design_id,acquisition_type,material,core,printed_name,card_configuration,card_snapshot,fulfillment_status,created_at')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: false })
  if (error) throw new Error('Unable to load your physical cards')
  return (data ?? []) as PhysicalCard[]
}

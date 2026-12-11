'use server'

import { requireVerifiedAdminAccount } from '@/lib/auth/account'
import { getPublicEnv } from '@/lib/env'
import { createAdminClient } from '@/lib/supabase/admin'

export type TrackedCardLinkState = { url?: string; error?: string }

export async function issueTrackedCardLink(kind: 'order' | 'gift', id: string, _previous: TrackedCardLinkState, _form: FormData): Promise<TrackedCardLinkState> {
  await requireVerifiedAdminAccount()
  if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(id)) return { error: 'Invalid card reference.' }
  try {
    // Preview NFC links must never point at production.
    const origin = process.env.VERCEL_ENV === 'preview'
      ? 'https://' + process.env.VERCEL_URL
      : getPublicEnv().siteUrl
    if (process.env.VERCEL_ENV === 'preview' && !process.env.VERCEL_URL) return { error: 'Preview URL is unavailable.' }
    const { data, error } = await createAdminClient().rpc('issue_iq_tracked_card', { p_kind: kind, p_source_id: id })
    if (error) return { error: 'Couldn’t create the tracked link. Try again.' }
    if (typeof data !== 'string') return { error: 'This card needs a confirmed, published profile before tracking can be enabled.' }
    return { url: new URL('/t/' + data, origin).href }
  } catch { return { error: 'Couldn’t create the tracked link. Try again.' } }
}

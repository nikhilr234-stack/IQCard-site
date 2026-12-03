import { requireAdminAccount } from '@/lib/auth/account'
import { createAdminClient } from '@/lib/supabase/admin'
import { normalizePresentation } from '@/lib/profile/presentation'
import type { Profile, ProfileLink } from '@/lib/profile/types'

export async function getAdminProfilePreview(clientId: string) {
  await requireAdminAccount()
  const admin = createAdminClient()
  const { data: profile, error } = await admin.from('profiles').select('*, profile_links(*)').eq('owner_id', clientId).maybeSingle()
  if (error) throw new Error('Unable to load profile preview.')
  if (!profile) return null
  const { data: settings, error: settingsError } = await admin.from('profile_presentations').select('draft').eq('profile_id', profile.id).maybeSingle()
  if (settingsError) throw new Error('Unable to load profile presentation.')
  const presentation = normalizePresentation({ draft: settings?.draft }).draft
  const mediaUrl = (asset: 'portrait' | 'cover') => `/api/admin/profile-media?clientId=${encodeURIComponent(clientId)}&asset=${asset}`
  const photoPath = (presentation.template === 'cover' ? presentation.cover.photoPathOverride : null) || profile.photo_path
  const links = ((profile.profile_links ?? []) as ProfileLink[]).filter((link) => link.archived_at == null)
  return {
    profile: { ...profile, profile_links: links, photo_path: photoPath, photo_url: photoPath ? mediaUrl('portrait') : null } as Profile,
    presentation: { ...presentation, cover: { ...presentation.cover, coverPath: presentation.cover.coverPath ? mediaUrl('cover') : null, photoPathOverride: null } },
  }
}

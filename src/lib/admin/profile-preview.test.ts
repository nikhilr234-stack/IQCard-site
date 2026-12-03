import { beforeEach, describe, expect, it, vi } from 'vitest'
import { requireAdminAccount } from '@/lib/auth/account'
import { createAdminClient } from '@/lib/supabase/admin'
import { getAdminProfilePreview } from './profile-preview'

vi.mock('@/lib/auth/account', () => ({ requireAdminAccount: vi.fn() }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: vi.fn() }))

describe('private admin profile preview', () => {
  beforeEach(() => vi.resetAllMocks())

  it('requires administrator access before loading any private data', async () => {
    vi.mocked(requireAdminAccount).mockRejectedValue(new Error('admin only'))
    await expect(getAdminProfilePreview('client-1')).rejects.toThrow('admin only')
    expect(createAdminClient).not.toHaveBeenCalled()
  })

  it('loads the draft presentation and uses authenticated media URLs', async () => {
    const profile = { id: 'profile-1', owner_id: 'client-1', slug: 'ada', full_name: 'Ada', photo_path: 'client-1/photo.webp', profile_links: [{ id: 'live-link', archived_at: null }, { id: 'old-link', archived_at: '2026-12-03T16:00:00Z' }, { id: 'pre-migration-link' }] }
    const rows: Record<string, unknown> = { profiles: profile, profile_presentations: { draft: { template: 'cover', cover: { coverPath: 'client-1/cover.webp', photoPathOverride: 'client-1/override.webp' } }, published: { template: 'minimal' } } }
    vi.mocked(createAdminClient).mockReturnValue({ from: (table: string) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: rows[table], error: null }) }) }) }) } as never)
    const result = await getAdminProfilePreview('client-1')
    expect(result?.presentation.template).toBe('cover')
    expect(result?.profile.profile_links.map(({ id }) => id)).toEqual(['live-link', 'pre-migration-link'])
    expect(result?.profile.photo_url).toBe('/api/admin/profile-media?clientId=client-1&asset=portrait')
    expect(result?.presentation.cover.coverPath).toBe('/api/admin/profile-media?clientId=client-1&asset=cover')
    expect(result?.presentation.cover.photoPathOverride).toBeNull()
  })

  it('returns no preview for a missing client profile', async () => {
    vi.mocked(createAdminClient).mockReturnValue({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }) } as never)
    await expect(getAdminProfilePreview('missing')).resolves.toBeNull()
  })

  it('keeps a non-cover template without a regular photo from displaying a cover-only portrait override', async () => {
    const rows: Record<string, unknown> = { profiles: { id: 'profile-1', owner_id: 'client-1', slug: 'ada', photo_path: null }, profile_presentations: { draft: { template: 'minimal', cover: { photoPathOverride: 'client-1/override.webp' } } } }
    vi.mocked(createAdminClient).mockReturnValue({ from: (table: string) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: rows[table], error: null }) }) }) }) } as never)
    expect((await getAdminProfilePreview('client-1'))?.profile.photo_url).toBeNull()
  })
})

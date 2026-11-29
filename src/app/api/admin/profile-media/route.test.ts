import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getCurrentAccount } from '@/lib/auth/account'
import { createAdminClient } from '@/lib/supabase/admin'
import { GET } from './route'

vi.mock('@/lib/auth/account', () => ({ getCurrentAccount: vi.fn() }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: vi.fn() }))

describe('admin private profile media', () => {
  beforeEach(() => vi.resetAllMocks())

  it.each([null, { id: 'client-1', email: 'client@example.com', role: 'client' as const }])('rejects non-administrators before accessing storage', async (account) => {
    vi.mocked(getCurrentAccount).mockResolvedValue(account)
    const response = await GET(new Request('https://iqcard.test/api/admin/profile-media?clientId=client-1&asset=cover'))
    expect(response.status).toBe(404)
    expect(response.headers.get('Cache-Control')).toContain('no-store')
    expect(createAdminClient).not.toHaveBeenCalled()
  })

  it('serves only the stored draft cover with private caching', async () => {
    vi.mocked(getCurrentAccount).mockResolvedValue({ id: 'admin-1', email: 'admin@example.com', role: 'admin' })
    const rows: Record<string, unknown> = { profiles: { id: 'profile-1', owner_id: 'client-1', photo_path: null }, profile_presentations: { draft: { cover: { coverPath: 'client-1/cover.webp' } } } }
    const download = vi.fn(async () => ({ data: new Blob(['image'], { type: 'image/webp' }), error: null }))
    vi.mocked(createAdminClient).mockReturnValue({ from: (table: string) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: rows[table], error: null }) }) }) }), storage: { from: () => ({ download }) } } as never)
    const response = await GET(new Request('https://iqcard.test/api/admin/profile-media?clientId=client-1&asset=cover&path=other-user/private.webp'))
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('image')
    expect(response.headers.get('Cache-Control')).toContain('no-store')
    expect(download).toHaveBeenCalledWith('client-1/cover.webp')
  })

  it('does not serve a stored path belonging to another profile owner', async () => {
    vi.mocked(getCurrentAccount).mockResolvedValue({ id: 'admin-1', email: 'admin@example.com', role: 'admin' })
    const rows: Record<string, unknown> = { profiles: { id: 'profile-1', owner_id: 'client-1', photo_path: 'other-user/private.webp' }, profile_presentations: { draft: {} } }
    const download = vi.fn()
    vi.mocked(createAdminClient).mockReturnValue({ from: (table: string) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: rows[table], error: null }) }) }) }), storage: { from: () => ({ download }) } } as never)
    expect((await GET(new Request('https://iqcard.test/api/admin/profile-media?clientId=client-1&asset=portrait'))).status).toBe(404)
    expect(download).not.toHaveBeenCalled()
  })

  it.each(['client-1/%2e%2e/other/private.webp', 'client-1/photo.webp?download=other', 'client-1/photo.webp#other'])('rejects ambiguous object keys: %s', async (path) => {
    vi.mocked(getCurrentAccount).mockResolvedValue({ id: 'admin-1', email: 'admin@example.com', role: 'admin' })
    const rows: Record<string, unknown> = { profiles: { id: 'profile-1', owner_id: 'client-1', photo_path: path }, profile_presentations: { draft: {} } }
    const download = vi.fn(async () => ({ data: new Blob(['private'], { type: 'image/webp' }), error: null }))
    vi.mocked(createAdminClient).mockReturnValue({ from: (table: string) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: rows[table], error: null }) }) }) }), storage: { from: () => ({ download }) } } as never)
    expect((await GET(new Request('https://iqcard.test/api/admin/profile-media?clientId=client-1&asset=portrait'))).status).toBe(404)
    expect(download).not.toHaveBeenCalled()
  })

  it('uses the regular portrait for templates that do not render the cover override', async () => {
    vi.mocked(getCurrentAccount).mockResolvedValue({ id: 'admin-1', email: 'admin@example.com', role: 'admin' })
    const rows: Record<string, unknown> = { profiles: { id: 'profile-1', owner_id: 'client-1', photo_path: 'client-1/photo.webp' }, profile_presentations: { draft: { template: 'minimal', cover: { photoPathOverride: 'client-1/override.webp' } } } }
    const download = vi.fn(async () => ({ data: new Blob(['image'], { type: 'image/webp' }), error: null }))
    vi.mocked(createAdminClient).mockReturnValue({ from: (table: string) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: rows[table], error: null }) }) }) }), storage: { from: () => ({ download }) } } as never)
    await GET(new Request('https://iqcard.test/api/admin/profile-media?clientId=client-1&asset=portrait'))
    expect(download).toHaveBeenCalledWith('client-1/photo.webp')
  })
})

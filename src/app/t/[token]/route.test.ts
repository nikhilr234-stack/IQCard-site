import { describe, expect, it, vi, beforeEach } from 'vitest'

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ rpc }) }))
import { GET, HEAD } from './route'

const token = '27b7167d-dcf6-4e51-9632-ccb986e6d6b7'
const ctx = { params: Promise.resolve({ token }) }
const req = (headers: Record<string,string> = {}) => new Request('https://iqcard.in/t/' + token, { headers })
beforeEach(() => {
  rpc.mockReset()
  rpc.mockResolvedValueOnce({ data: 'rajesh', error: null }).mockResolvedValueOnce({ error: null })
})

describe('tracked card link', () => {
  it('redirects to the public profile, recording only token and device category', async () => {
    const result = await GET(req({ 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' }), ctx)
    expect(result.status).toBe(307)
    expect(result.headers.get('location')).toBe('https://iqcard.in/rajesh')
    expect(result.headers.get('cache-control')).toContain('no-store')
    expect(rpc).toHaveBeenNthCalledWith(2,'record_iq_tracked_tap',{ p_token:token,p_device:'iPhone' })
  })
  it('serves HEAD and preload requests without counting them', async () => {
    await HEAD(req(), ctx)
    expect(rpc).toHaveBeenCalledTimes(1)
    rpc.mockReset().mockResolvedValue({ data:'rajesh',error:null })
    await GET(req({ 'sec-purpose':'prefetch' }),ctx)
    expect(rpc).toHaveBeenCalledTimes(1)
  })
  it('keeps the profile redirect working when event recording throws', async () => {
    rpc.mockReset().mockResolvedValueOnce({ data:'rajesh',error:null }).mockRejectedValueOnce(new Error('database error'))
    expect((await GET(req(),ctx)).headers.get('location')).toBe('https://iqcard.in/rajesh')
  })
  it('rejects malformed tokens without a database call', async () => {
    expect((await GET(req(),{params:Promise.resolve({token:'bad'})})).status).toBe(404)
    expect(rpc).not.toHaveBeenCalled()
  })
})

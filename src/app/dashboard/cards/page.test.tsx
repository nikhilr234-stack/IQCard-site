import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const deps = vi.hoisted(() => ({ account: vi.fn(), designs: vi.fn(), cards: vi.fn() }))
vi.mock('@/lib/auth/account', () => ({ requireAuthenticatedAccount: deps.account }))
vi.mock('@/lib/cards/repository', () => ({ listSavedCardDesigns: deps.designs, listPhysicalCards: deps.cards }))
vi.mock('../saved-card-renderer', () => ({ SavedCardRenderer: () => <div>Card preview</div> }))

describe('My Cards dashboard', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    deps.account.mockResolvedValue({ id: 'owner-1', email: 'owner@example.test' })
    deps.designs.mockResolvedValue([
      { design_id: 'IQD-ABC123', payload: { schemaVersion: '1.0', configuration: { material: 'Walnut', identity: { name: 'Saved Walnut', tone: 'dark', composition: 'signature' }, backLayout: 'pure' } } },
      { design_id: 'IQD-DEF456', payload: { schemaVersion: '1.0', configuration: { material: 'Graphite', identity: { name: 'Saved Graphite', tone: 'dark', composition: 'signature' }, backLayout: 'pure' } } },
    ])
    deps.cards.mockResolvedValue([
      { id: 'gift-1', profile_id: 'profile-1', order_id: null, design_id: null, acquisition_type: 'gifted', material: null, core: null, printed_name: 'Gift Recipient', card_configuration: {}, card_snapshot: {}, fulfillment_status: 'delivered', created_at: '2026-12-02T00:00:00Z' },
    ])
  })

  it('lists gifted physical inventory and multiple owned designs with card-specific purchase links', async () => {
    const { default: Page } = await import('./page')
    const html = renderToStaticMarkup(await Page())
    expect(html).toContain('My Cards')
    expect(html).toContain('GIFTED CARD')
    expect(html).toContain('Gift Recipient')
    expect(html).toContain('Saved Walnut')
    expect(html).toContain('Saved Graphite')
    expect(html).toContain('/dashboard/orders/checkout?design=IQD-ABC123')
    expect(html).toContain('/dashboard/orders/checkout?design=IQD-DEF456')
    expect(html).toContain('/customize?new=1')
  })
})

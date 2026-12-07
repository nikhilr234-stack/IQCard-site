import { describe, expect, it, vi } from 'vitest'

import type { Client } from '@/features/admin/types'
import { getVerifiedCurrentAccount, requireAdminAccount } from '@/lib/auth/account'
import { listAdminWorkshopCounts } from '@/lib/orders/repository'
import { listAdminClients } from '@/lib/admin/repository'
import { AdminDashboard } from '@/features/admin/AdminDashboard'
import AdminPage from './page'

vi.mock('@/lib/auth/account', () => ({ requireAdminAccount: vi.fn(), getVerifiedCurrentAccount: vi.fn() }))
vi.mock('@/lib/orders/repository', () => ({ listAdminWorkshopCounts: vi.fn() }))
vi.mock('@/lib/admin/repository', () => ({ listAdminClients: vi.fn() }))
vi.mock('@/features/admin/AdminDashboard', () => ({ AdminDashboard: vi.fn(() => null) }))
vi.mock('@/app/actions/admin', () => ({
  onboardClient: vi.fn(),
  resendClientInvite: vi.fn(),
  setClientPublication: vi.fn(),
  setClientPublicationForClient: vi.fn(),
  updateClientSegment: vi.fn(),
}))

const clients: Client[] = [{
  id: 'client-1', name: 'Ada Lovelace', email: 'ada@example.com', status: 'Draft', profileUrl: '/ada', joinedAt: '2026-09-01T00:00:00Z', completion: 50, lastActiveAt: null, segment: 'Technology', inviteOpened: true, startedProfile: true, completedProfile: false,
}]

function findDashboard(node: unknown): { props: { clients: Client[]; actions: Record<string, unknown>; orderCounts: unknown } } | null {
  if (!node || typeof node !== 'object') return null
  const element = node as { type?: unknown; props?: { children?: unknown } }
  if (element.type === AdminDashboard) return element as { props: { clients: Client[]; actions: Record<string, unknown>; orderCounts: unknown } }
  const children = element.props?.children
  for (const child of Array.isArray(children) ? children : [children]) {
    const found = findDashboard(child)
    if (found) return found
  }
  return null
}

describe('/admin page', () => {
  it('requires an administrator, loads canonical clients, and mounts the dashboard with action adapters', async () => {
    vi.mocked(requireAdminAccount).mockResolvedValue({ id: 'admin-1', email: 'admin@example.com', role: 'admin' })
    vi.mocked(listAdminClients).mockResolvedValue(clients)
    vi.mocked(getVerifiedCurrentAccount).mockResolvedValue(null)

    const page = await AdminPage({ searchParams: Promise.resolve({}) })
    const dashboard = findDashboard(page)

    expect(requireAdminAccount).toHaveBeenCalledOnce()
    expect(listAdminClients).toHaveBeenCalledOnce()
    expect(listAdminWorkshopCounts).not.toHaveBeenCalled()
    expect(dashboard?.props.clients).toBe(clients)
    expect(Object.keys(dashboard?.props.actions ?? {})).toEqual(['onOnboard', 'onPublish', 'onUnpublish', 'onResend', 'onSegmentChange'])
  })

  it('only loads order counts for the same verified admin', async () => {
    vi.clearAllMocks()
    const admin = { id: 'admin-1', email: 'admin@example.com', role: 'admin' } as const
    vi.mocked(requireAdminAccount).mockResolvedValue(admin)
    vi.mocked(getVerifiedCurrentAccount).mockResolvedValue(admin)
    vi.mocked(listAdminClients).mockResolvedValue(clients)
    const counts = { awaiting_nfc: 1, ready_to_print: 2, in_production: 0 }
    vi.mocked(listAdminWorkshopCounts).mockResolvedValue(counts)
    const page = await AdminPage({ searchParams: Promise.resolve({}) })
    expect(findDashboard(page)?.props.orderCounts).toEqual(counts)
    expect(listAdminWorkshopCounts).toHaveBeenCalledOnce()
  })
})

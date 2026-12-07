/** @vitest-environment jsdom */

import { act } from 'react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AdminDashboard, type AdminDashboardActions } from './AdminDashboard'
import type { Client } from './types'

;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()

const clients: Client[] = [
  { id: 'draft-1', name: 'Ada Lovelace', email: 'ada@example.com', status: 'Draft', profileUrl: '/ada', joinedAt: daysAgo(10), completion: 70, lastActiveAt: daysAgo(2), segment: 'Technology', inviteOpened: true, startedProfile: true, completedProfile: false },
]

const actions: AdminDashboardActions = {
  onOnboard: vi.fn(async () => undefined),
  onPublish: vi.fn(async () => undefined),
  onUnpublish: vi.fn(async () => undefined),
  onResend: vi.fn(async () => undefined),
  onSegmentChange: vi.fn(async () => undefined),
}

function button(host: HTMLElement, name: RegExp) {
  const match = [...host.querySelectorAll<HTMLButtonElement>('button')].find((candidate) => name.test(candidate.getAttribute('aria-label') ?? candidate.textContent ?? ''))
  if (!match) throw new Error(`Missing button: ${name}`)
  return match
}

function setValue(element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string) {
  const prototype = element instanceof HTMLInputElement ? HTMLInputElement.prototype : element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLSelectElement.prototype
  const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value')
  descriptor?.set?.call(element, value)
  element.dispatchEvent(new Event('input', { bubbles: true }))
  element.dispatchEvent(new Event('change', { bubbles: true }))
}

describe('AdminDashboard', () => {
  let host: HTMLDivElement
  let root: Root
  let stylesheet: HTMLStyleElement

  beforeEach(async () => {
    window.history.replaceState(null, '', window.location.pathname)
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    stylesheet = document.createElement('style')
    stylesheet.textContent = readFileSync(resolve(process.cwd(), 'src/features/admin/admin.css'), 'utf8')
    document.head.append(stylesheet)
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await act(async () => root.render(<AdminDashboard clients={clients} actions={actions} />))
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    host.remove()
    stylesheet.remove()
    vi.clearAllMocks()
  })

  it('renders the clients heading, accessible search, and quick insights from clients', () => {
    expect(host.querySelector('h1')?.textContent).toBe('Operations')
    expect(host.querySelector<HTMLInputElement>('[aria-label="Search clients"]')).not.toBeNull()
    expect(host.textContent).toContain('Quick insights')
  })

  it('gives an administrator a direct link to their personal dashboard', () => {
    const personalDashboard = [...host.querySelectorAll<HTMLAnchorElement>('a')].find((link) => link.textContent?.trim() === 'Your dashboard')

    expect(personalDashboard?.getAttribute('href')).toBe('/dashboard')
  })

  it('puts operational work before clients, with analytics closed by default', () => {
    const queue = host.querySelector('.workshop-queue')!
    expect(queue.textContent).toContain('Needs attention')
    expect(queue.compareDocumentPosition(host.querySelector('#admin-clients')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(host.querySelector('#admin-analytics')?.hasAttribute('hidden')).toBe(true)
  })

  it('uses authenticated preview for draft profiles instead of exposing a dead public link', () => {
    expect(host.querySelector('.client-table-panel a[href="/admin/clients/draft-1/preview"]')?.textContent).toBe('Preview profile')
    expect(host.querySelector('.client-table-panel a[href="/ada"]')).toBeNull()
  })

  it('switches views from navigation and restores the active location', async () => {
    const link = host.querySelector<HTMLAnchorElement>('a[href="#admin-clients"]')!
    await act(async () => link.click())
    expect(host.querySelector('#top')?.hasAttribute('hidden')).toBe(true)
    expect(host.querySelector('#admin-clients')?.hasAttribute('hidden')).toBe(false)
    expect(link.getAttribute('aria-current')).toBe('location')
    await act(async () => {
      window.history.pushState(null, '', '#admin-analytics')
      window.dispatchEvent(new Event('popstate'))
    })
    expect(host.querySelector('#admin-analytics')?.hasAttribute('hidden')).toBe(false)
    window.history.replaceState(null, '', window.location.pathname)
  })

  it('provides a persistent private notes column for the administrator', async () => {
    const notes = host.querySelector<HTMLTextAreaElement>('[aria-label="Admin notes"]')

    expect(notes).not.toBeNull()
    await act(async () => setValue(notes!, 'Call printer about walnut cards'))
    expect(window.localStorage.getItem('iq-admin-notes')).toBe('Call printer about walnut cards')
  })

  it('connects the administrator to the fulfillment queue', () => {
    expect(host.querySelector('.workshop-nav a[href="/admin/orders"]')?.textContent).toBe('Orders')
  })

  it('lets the administrator sign out to switch accounts', () => {
    const signOut = button(host, /^sign out$/i)
    expect(signOut.type).toBe('submit')
    expect(signOut.form?.getAttribute('action')).toBe('/auth/sign-out')
    expect(signOut.form?.method).toBe('post')
    expect(host.querySelector('.workshop-nav a[href="/admin/gifts/new"]')).not.toBeNull()
  })

  it('delegates publishing to the injected action without mutating the client list', async () => {
    await act(async () => button(host, /publish ada lovelace/i).click())

    expect(actions.onPublish).toHaveBeenCalledWith('draft-1')
    expect(clients[0].status).toBe('Draft')
  })

  it('keeps onboarding values and reports an accessible error when an invitation fails', async () => {
    const onOnboard = vi.fn(async () => { throw new Error('Invitation service unavailable') })
    await act(async () => root.render(<AdminDashboard clients={clients} actions={{ ...actions, onOnboard }} />))

    await act(async () => {
      setValue(host.querySelector<HTMLInputElement>('[aria-label="Client email"]')!, 'ada@example.com')
      setValue(host.querySelector<HTMLInputElement>('[aria-label="Client name"]')!, 'Ada Lovelace')
      setValue(host.querySelector<HTMLSelectElement>('[aria-label="Client segment"]')!, 'Technology')
    })
    await act(async () => host.querySelector<HTMLInputElement>('[aria-label="Client email"]')!.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))

    expect(host.querySelector<HTMLInputElement>('[aria-label="Client email"]')!.value).toBe('ada@example.com')
    expect(host.querySelector<HTMLInputElement>('[aria-label="Client name"]')!.value).toBe('Ada Lovelace')
    expect(host.querySelector<HTMLSelectElement>('[aria-label="Client segment"]')!.value).toBe('Technology')
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('could not be completed')
  })

  it('keeps the onboarding email and send action on dedicated rows', () => {
    const email = host.querySelector<HTMLInputElement>('[aria-label="Client email"]')!
    const submit = button(host, /send access link/i)

    expect(getComputedStyle(email.closest('label')!).gridColumn).toBe('1 / -1')
    expect(getComputedStyle(submit).gridColumn).toBe('1 / -1')
  })

  it('renders nine data-derived overview cards and lets admins choose rows per page', async () => {
    const tableClients = Array.from({ length: 6 }, (_, index): Client => ({
      ...clients[0],
      id: `client-${index}`,
      name: `Client ${index + 1}`,
      email: `client-${index + 1}@example.com`,
      joinedAt: daysAgo(index + 1),
    }))
    await act(async () => root.render(<AdminDashboard clients={tableClients} actions={actions} />))

    expect(host.querySelectorAll('.kpi-card')).toHaveLength(9)
    const rowsPerPage = host.querySelector<HTMLSelectElement>('[aria-label="Rows per page"]')
    expect(rowsPerPage).not.toBeNull()
    await act(async () => setValue(rowsPerPage!, '10'))
    expect(host.textContent).toContain('Showing 1–6 of 6 clients')
  })

  it('shows completed profiles as an approval action and does not offer invite resend', async () => {
    const reviewClient: Client = { ...clients[0], status: 'Review', completion: 100, completedProfile: true }
    await act(async () => root.render(<AdminDashboard clients={[reviewClient]} actions={actions} />))

    expect(button(host, /approve and publish ada lovelace/i).textContent).toBe('Approve')
    expect(host.querySelector('[aria-label="Resend invite to Ada Lovelace"]')).toBeNull()
  })

  it('filters the directory from an analytical selection and clears the active view', async () => {
    await act(async () => button(host, /draft profiles/i).click())

    expect(host.textContent).toContain('Active view: Draft profiles')
    await act(async () => button(host, /^clear$/i).click())
    expect(host.textContent).not.toContain('Active view: Draft profiles')
  })

  it('puts all awaiting approvals above onboarding even when directory filters exclude them', async () => {
    const review: Client = { ...clients[0], id: 'review-1', name: 'Review Person', status: 'Review', profileUrl: '/review-person', joinedAt: daysAgo(120), completedProfile: true }
    await act(async () => root.render(<AdminDashboard clients={[...clients, review, { ...clients[0], id: 'live-1', status: 'Live' }]} actions={actions} />))
    await act(async () => setValue(host.querySelector<HTMLInputElement>('[aria-label="Search clients"]')!, 'Nobody'))
    const queue = host.querySelector<HTMLElement>('[aria-labelledby="approval-queue-title"]')
    expect(queue).not.toBeNull()
    expect(queue!.textContent).toContain('Review Person')
    expect(queue!.textContent).toContain('/review-person')
    expect(queue!.querySelectorAll('li')).toHaveLength(1)
    expect(queue!.querySelector('a')?.getAttribute('href')).toBe('/admin/clients/review-1/preview')
    const onboarding = host.querySelector('[aria-labelledby="onboard-title"]')!
    expect(queue!.compareDocumentPosition(onboarding) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('prevents repeated approval clicks, retains failures, and removes the row only after server data says live', async () => {
    const review: Client = { ...clients[0], status: 'Review', completedProfile: true }
    let rejectApproval!: (error: Error) => void
    const onPublish = vi.fn(() => new Promise<void>((_resolve, reject) => { rejectApproval = reject }))
    await act(async () => root.render(<AdminDashboard clients={[review]} actions={{ ...actions, onPublish }} />))
    const queue = () => host.querySelector<HTMLElement>('[aria-labelledby="approval-queue-title"]')!
    const approve = () => queue().querySelector<HTMLButtonElement>('button')!
    await act(async () => approve().click())
    expect(approve().disabled).toBe(true)
    await act(async () => approve().click())
    expect(onPublish).toHaveBeenCalledTimes(1)
    await act(async () => rejectApproval(new Error('offline')))
    expect(queue().querySelector('[role="alert"]')?.textContent).toContain('could not be approved')
    expect(queue().textContent).toContain('Ada Lovelace')
    expect(approve().disabled).toBe(false)
    await act(async () => root.render(<AdminDashboard clients={[{ ...review, status: 'Live' }]} actions={actions} />))
    expect(queue().querySelectorAll('li')).toHaveLength(0)
    expect(queue().textContent).toContain('No profiles awaiting approval')
  })

  it('deduplicates approval requests made from the queue and directory at the same time', async () => {
    const review: Client = { ...clients[0], status: 'Review', completedProfile: true }
    let complete!: () => void
    const onPublish = vi.fn(() => new Promise<void>((resolve) => { complete = resolve }))
    await act(async () => root.render(<AdminDashboard clients={[review]} actions={{ ...actions, onPublish }} />))
    await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Approve & make live: Ada Lovelace"]')!.click())
    await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Approve and publish Ada Lovelace"]')!.click())
    expect(onPublish).toHaveBeenCalledTimes(1)
    await act(async () => complete())
  })

  it('overrides the app-wide narrow main rule so the desktop dashboard can use its grid width', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/features/admin/admin.css'), 'utf8')

    expect(css).toContain('.iq-admin-dashboard .admin-shell__main { width: 100%; max-width: none; margin: 0;')
    expect(css).toContain('.operations-main { width:min(100% - 48px,1440px); max-width:none; min-width:0;')
  })
})

'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { FiArrowUpRight, FiPlus, FiPrinter, FiGift, FiUsers } from 'react-icons/fi'
import type { WorkshopCounts } from '@/lib/orders/workshop'

import { applyDashboardView, filterClientsByDateRange, getCompletionDistribution, getDashboardKpis, getOnboardingChart, getOnboardingFunnel, getQuickInsights, getStatusBreakdown } from './selectors'
import type { Client, ClientStatus, DashboardView } from './types'
import { ApprovalQueue } from './components/ApprovalQueue'
import { AddClientPanel, type OnboardInput } from './components/AddClientPanel'
import { AdminSidebar, adminSectionByHash, type AdminSection } from './components/AdminSidebar'
import { AdminTopbar, ClientFilters, type WorkshopDateRange } from './components/AdminTopbar'
import { WorkshopQueue } from './components/WorkshopQueue'
import { ClientTable } from './components/ClientTable'
import { CompletionDistribution } from './components/CompletionDistribution'
import { InsightRail } from './components/InsightRail'
import { KpiStrip } from './components/KpiStrip'
import { OnboardingChart } from './components/OnboardingChart'
import { OnboardingFunnel } from './components/OnboardingFunnel'
import { StatusDonut } from './components/StatusDonut'
import { CardEngagement } from './components/CardEngagement'
import type { AdminEngagement } from '@/lib/analytics/admin-engagement'
import './admin.css'

export type AdminDashboardActions = { onOnboard: (input: OnboardInput) => Promise<void>; onPublish: (clientId: string) => Promise<void>; onUnpublish: (clientId: string) => Promise<void>; onResend: (clientId: string) => Promise<void>; onSegmentChange: (clientId: string, segment: string) => Promise<void> }

export function AdminDashboard({ clients, actions, initialNotice = '', orderCounts = null, engagement = null }: { clients: readonly Client[]; actions: AdminDashboardActions; initialNotice?: string; orderCounts?: WorkshopCounts | null; engagement?: AdminEngagement | null }) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<ClientStatus | 'All'>('All')
  const [dateRange, setDateRange] = useState<WorkshopDateRange>('all')
  const [activeView, setActiveView] = useState<DashboardView | null>(null)
  const [notice, setNotice] = useState(initialNotice)
  const [section, setSection] = useState<AdminSection>('overview')
  const headingRefs = useRef<Partial<Record<AdminSection, HTMLHeadingElement>>>({})
  useEffect(() => {
    const sync = () => setSection(adminSectionByHash[window.location.hash] ?? 'overview')
    sync()
    window.addEventListener('hashchange', sync)
    window.addEventListener('popstate', sync)
    return () => { window.removeEventListener('hashchange', sync); window.removeEventListener('popstate', sync) }
  }, [])

  function openSection(next: AdminSection, focus = true) {
    setSection(next)
    const hash = next === 'clients' ? '#admin-clients' : next === 'analytics' ? '#admin-analytics' : '#top'
    if (window.location.hash !== hash) window.history.pushState(null, '', hash)
    if (focus) window.requestAnimationFrame(() => {
      window.scrollTo(0, 0)
      headingRefs.current[next]?.focus({ preventScroll: true })
    })
  }
  const emailInputRef = useRef<HTMLInputElement>(null)
  const pendingApprovals = useRef(new Map<string, Promise<void>>())
  const kpis = useMemo(() => getDashboardKpis(clients), [clients])
  const statusBreakdown = useMemo(() => getStatusBreakdown(clients), [clients])
  const funnel = useMemo(() => getOnboardingFunnel(clients), [clients])
  const completion = useMemo(() => getCompletionDistribution(clients), [clients])
  const chart = useMemo(() => getOnboardingChart(clients), [clients])
  const insights = useMemo(() => getQuickInsights(clients), [clients])
  const directoryClients = useMemo(() => applyDashboardView(dateRange === 'all' ? clients : filterClientsByDateRange(clients, dateRange), activeView), [activeView, clients, dateRange])
  async function invoke(label: string, callback: () => Promise<void>) {
    setNotice('')
    try {
      await callback()
      setNotice(`${label} updated.`)
    } catch {
      setNotice(`${label} could not be completed. Please try again.`)
    }
  }

  function publishClient(id: string): Promise<void> {
    const existing = pendingApprovals.current.get(id)
    if (existing) return existing
    const request = Promise.resolve().then(() => actions.onPublish(id)).finally(() => pendingApprovals.current.delete(id))
    pendingApprovals.current.set(id, request)
    return request
  }

  async function onboard(input: OnboardInput) {
    setNotice('')
    await actions.onOnboard(input)
    setNotice('Client invitation updated.')
  }

  function focusOnboarding() {
    const behavior = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    openSection('clients', false)
    window.requestAnimationFrame(() => {
      emailInputRef.current?.focus()
      emailInputRef.current?.scrollIntoView?.({ behavior, block: 'center' })
    })
  }

  function selectView(view: DashboardView) {
    setActiveView(view)
    setQuery('')
    setStatus('All')
    setDateRange('all')
    openSection('clients')
  }

  return <div className="iq-admin-dashboard iq-workshop iq-operations">
    <header className="operations-header"><div className="operations-header-inner">
      <AdminSidebar active={section} onSection={openSection} />
      <AdminTopbar />
    </div></header>
    <main className="operations-main">
      <section id="top" className="operations-view" hidden={section !== 'overview'} aria-label="Operations overview">
        <div className="operations-overview-grid">
          <header className="operations-welcome">
            <p className="operations-label">IQ CARD / ADMIN</p>
            <h1 tabIndex={-1} ref={el => { if (el) headingRefs.current.overview = el }}>Operations</h1>
            <p>Get cards out the door and profiles ready to share.</p>
            <div className="operations-primary">
              <Link href="/admin/orders">Open order queue <FiArrowUpRight aria-hidden="true" /></Link>
              <button type="button" onClick={focusOnboarding}><FiPlus aria-hidden="true" /> Invite a client</button>
            </div>
            <span className="operations-mark" aria-hidden="true">iq</span>
          </header>
          <WorkshopQueue approvals={statusBreakdown.Review} orderCounts={orderCounts} />
        </div>
        <section className="operations-shortcuts" aria-label="Quick tools">
          <button type="button" onClick={() => openSection('clients')}><FiUsers aria-hidden="true" /><span><strong>Client directory</strong><small>Search and manage profiles</small></span><FiArrowUpRight aria-hidden="true" /></button>
          <Link href="/admin/gifts/new"><FiGift aria-hidden="true" /><span><strong>Gift maker</strong><small>Set up a card for someone</small></span><FiArrowUpRight aria-hidden="true" /></Link>
          <Link href="/admin/print"><FiPrinter aria-hidden="true" /><span><strong>Print desk</strong><small>Open production artwork</small></span><FiArrowUpRight aria-hidden="true" /></Link>
        </section>
        <div id="admin-approvals" className="workshop-section"><ApprovalQueue clients={clients} onApprove={publishClient} /></div>
      </section>
      <section id="admin-clients" className="operations-view" hidden={section !== 'clients'} aria-label="Client directory">
        <header className="operations-view-heading"><div><p className="operations-label">PEOPLE &amp; PROFILES</p><h1 tabIndex={-1} ref={el => { if (el) headingRefs.current.clients = el }}>Clients</h1></div><button type="button" className="primary-button" onClick={focusOnboarding}><FiPlus aria-hidden="true" /> Add a client</button></header>
        <ClientFilters query={query} status={status} dateRange={dateRange} onQueryChange={setQuery} onStatusChange={setStatus} onDateRangeChange={setDateRange} />
        {activeView ? <div className="active-view" role="status">Active view: {activeView.label}<button type="button" onClick={() => setActiveView(null)}>Clear</button></div> : null}<ClientTable clients={directoryClients} query={query} status={status} onPublish={(id) => invoke('Publication', () => publishClient(id))} onUnpublish={(id) => invoke('Publication', () => actions.onUnpublish(id))} onResend={(id) => invoke('Invitation', () => actions.onResend(id))} onSegmentChange={(id, segment) => invoke('Segment', () => actions.onSegmentChange(id, segment))} />
        <div className="workshop-section"><AddClientPanel onOnboard={onboard} emailInputRef={emailInputRef} /></div>
      </section>
      <section id="admin-analytics" className="operations-view" hidden={section !== 'analytics'} aria-label="Client analytics">
        <header className="operations-view-heading"><div><p className="operations-label">ACTIVITY &amp; GROWTH</p><h1 tabIndex={-1} ref={el => { if (el) headingRefs.current.analytics = el }}>Analytics</h1></div></header>
        <p className="admin-scope-note">These numbers include all clients. Select a metric to open the matching client list.</p>
        <CardEngagement data={engagement} /><KpiStrip onSelect={selectView} items={[{ icon: '◎', value: kpis.total, label: 'Total clients', view: { kind: 'funnel', label: 'Total clients', stage: 'invited' } }, { icon: '●', value: kpis.live, label: 'Live profiles', view: { kind: 'status', label: 'Live profiles', status: 'Live' } }, { icon: '◷', value: statusBreakdown.Review, label: 'Awaiting review', view: { kind: 'status', label: 'Awaiting review', status: 'Review' } }, { icon: '▤', value: kpis.draft, label: 'Draft profiles', view: { kind: 'status', label: 'Draft profiles', status: 'Draft' } }, { icon: '↗', value: kpis.published, label: 'Published profiles', view: { kind: 'funnel', label: 'Published profiles', stage: 'completed' } }, { icon: '◷', value: kpis.pendingInvites, label: 'Pending invites', view: { kind: 'status', label: 'Pending invites', status: 'Invited' } }, { icon: '◎', value: `${Math.round(kpis.activationRate)}%`, label: 'Activation rate', view: { kind: 'inviteOpened', label: 'Opened invites' } }, { icon: '◒', value: `${Math.round(kpis.completionRate)}%`, label: 'Avg. completion', view: { kind: 'completionRange', label: 'In-progress completion', min: 1, max: 99 } }, { icon: '▥', value: kpis.weeklyActive, label: 'Weekly active', view: { kind: 'weeklyActive', label: 'Weekly active' } }]} /><section className="analytics-grid" aria-label="Client analytics"><OnboardingChart points={chart} onSelect={(point) => selectView({ kind: 'joinedDate', label: point.date, date: point.date })} /><StatusDonut items={statusBreakdown} onSelect={(selected) => selectView({ kind: 'status', label: `${selected} clients`, status: selected })} /><OnboardingFunnel stages={[{ label: 'Invited', count: funnel.invited }, { label: 'Opened', count: funnel.openedInvite }, { label: 'Started', count: funnel.startedProfile }, { label: 'Completed', count: funnel.completedProfile }, { label: 'Live', count: funnel.live }]} onSelect={(stage) => selectView({ kind: 'funnel', label: `${stage.label} clients`, stage: stage.label.toLowerCase() as 'invited' | 'opened' | 'started' | 'completed' | 'live' })} /><CompletionDistribution buckets={completion} /></section>
            
        <InsightRail clients={clients} insights={insights} />
      </section>
      <p className="action-toast" role="status" aria-live="polite">{notice}</p>
    </main>
  </div>
}

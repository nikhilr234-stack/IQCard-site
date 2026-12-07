import Link from 'next/link'
import { SignOutButton } from '@/components/sign-out-button'
import type { ClientStatus, DashboardDateRange } from '../types'

const statuses: Array<ClientStatus | 'All'> = ['All', 'Live', 'Review', 'Draft', 'Invited', 'No profile']
export type WorkshopDateRange = DashboardDateRange | 'all'

export function AdminTopbar() {
  return <div className="workshop-account">
    <Link href="/dashboard">Your dashboard</Link>
    <SignOutButton />
  </div>
}

export function ClientFilters({ query, status, dateRange, onQueryChange, onStatusChange, onDateRangeChange }: {
  query: string; status: ClientStatus | 'All'; dateRange: WorkshopDateRange
  onQueryChange: (value: string) => void; onStatusChange: (value: ClientStatus | 'All') => void
  onDateRangeChange: (value: WorkshopDateRange) => void
}) {
  return <div className="workshop-filters" role="group" aria-label="Client filters">
    <label>Find a client<input type="search" aria-label="Search clients" placeholder="Name, email, or segment" value={query} onChange={e => onQueryChange(e.target.value)} /></label>
    <label>Status<select aria-label="Filter by status" value={status} onChange={e => onStatusChange(e.target.value as ClientStatus | 'All')}>{statuses.map(s => <option key={s} value={s}>{s === 'All' ? 'All statuses' : s}</option>)}</select></label>
    <label>Joined<select aria-label="Date range" value={dateRange} onChange={e => onDateRangeChange(e.target.value === 'all' ? 'all' : Number(e.target.value) as DashboardDateRange)}>
      <option value="all">Any time</option>{[7, 14, 30, 90].map(days => <option key={days} value={days}>Last {days} days</option>)}
    </select></label>
  </div>
}

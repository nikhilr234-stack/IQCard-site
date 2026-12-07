'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { FiActivity, FiGrid, FiPackage, FiPrinter, FiGift, FiUsers } from 'react-icons/fi'

const destinations = [
  { href: '#top', label: 'Overview', Icon: FiGrid },
  { href: '/admin/orders', label: 'Orders', Icon: FiPackage },
  { href: '#admin-clients', label: 'Clients', Icon: FiUsers },
  { href: '/admin/gifts/new', label: 'Create a gift', Icon: FiGift },
  { href: '/admin/print', label: 'Print desk', Icon: FiPrinter },
  { href: '#admin-analytics', label: 'Analytics', Icon: FiActivity },
] as const

export function AdminSidebar() {
  const [notes, setNotes] = useState('')
  useEffect(() => {
    try { setNotes(window.localStorage.getItem('iq-admin-notes') ?? '') } catch {}
  }, [])

  function updateNotes(value: string) {
    setNotes(value)
    try { window.localStorage.setItem('iq-admin-notes', value) } catch {}
  }

  return <div className="workshop-sidebar">
    <Link href="/admin" className="workshop-wordmark" aria-label="IQ Card admin home">iq <span>WORKSHOP</span></Link>
    <nav aria-label="Admin navigation" className="workshop-nav">
      {destinations.map(({ href, label, Icon }) => <Link key={href} href={href}
        onClick={href === '#admin-analytics' ? () => { document.getElementById('admin-analytics')?.setAttribute('open', '') } : undefined}>
        <Icon aria-hidden="true" />{label}
      </Link>)}
    </nav>
    <details className="workshop-notes">
      <summary>Private notes</summary>
      <div><label htmlFor="workshop-notes">Saved in this browser</label><button type="button" aria-label="Clear admin notes" onClick={() => updateNotes('')}>Clear</button></div>
      <textarea id="workshop-notes" aria-label="Admin notes" value={notes} onChange={(event) => updateNotes(event.target.value)} placeholder="Things to follow up…" />
    </details>
  </div>
}

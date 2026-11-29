'use client'

import { useRef, useState } from 'react'
import type { Client } from '../types'

function ApprovalRow({ client, onApprove }: { client: Client; onApprove: (id: string) => Promise<void> }) {
  const busy = useRef(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [approved, setApproved] = useState(false)

  async function approve() {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setError('')
    try {
      await onApprove(client.id)
      setApproved(true)
    } catch {
      setError(`${client.name} could not be approved. Please try again.`)
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  return <li className="approval-row">
    <span className="initial-avatar" aria-hidden="true">{client.name.charAt(0).toUpperCase()}</span>
    <div className="approval-row__identity"><strong>{client.name}</strong><span>{client.profileUrl ?? 'Address not set'}</span><small>{client.email}</small></div>
    <div className="approval-row__actions">
      <a className="secondary-button" href={`/admin/clients/${encodeURIComponent(client.id)}/preview`} target="_blank" rel="noreferrer" aria-label={`Preview ${client.name}`}>Preview profile</a>
      <button className="primary-button" type="button" disabled={pending || approved} onClick={() => void approve()} aria-label={`Approve & make live: ${client.name}`}>{pending ? 'Approving…' : approved ? 'Approved' : 'Approve & make live'}</button>
    </div>
    {error ? <p className="approval-row__error" role="alert">{error}</p> : null}
    {approved ? <p className="approval-row__feedback" role="status">{client.name} is now live.</p> : null}
  </li>
}

export function ApprovalQueue({ clients, onApprove }: { clients: readonly Client[]; onApprove: (id: string) => Promise<void> }) {
  const awaiting = clients.filter((client) => client.status === 'Review')
  return <section className="approval-queue panel" aria-labelledby="approval-queue-title">
    <header className="approval-queue__header"><div><span className="eyebrow">READY FOR YOUR REVIEW</span><h2 id="approval-queue-title">Profiles awaiting approval</h2><p>Preview each profile, then approve it to make it live.</p></div><span className="approval-queue__count" aria-label={`${awaiting.length} profiles awaiting approval`}>{awaiting.length}</span></header>
    {awaiting.length ? <ul className="approval-queue__list">{awaiting.map((client) => <ApprovalRow key={client.id} client={client} onApprove={onApprove} />)}</ul> : <p className="approval-queue__empty">No profiles awaiting approval. New submissions will appear here.</p>}
  </section>
}

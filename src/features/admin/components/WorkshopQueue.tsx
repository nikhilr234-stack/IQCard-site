import Link from 'next/link'
import { FiArrowRight, FiCheckCircle, FiClock, FiPackage, FiPrinter } from 'react-icons/fi'
import type { WorkshopCounts } from '@/lib/orders/workshop'

export function WorkshopQueue({ approvals, orderCounts }: { approvals: number; orderCounts: WorkshopCounts | null }) {
  const rows = [
    { label: 'Profiles to approve', description: 'Preview submissions before making them live.', count: approvals, href: '#admin-approvals', Icon: FiCheckCircle },
    { label: 'Ready to print', description: 'Paid orders with a confirmed, live NFC profile.', count: orderCounts?.ready_to_print, href: '/admin/orders?status=ready_to_print', Icon: FiPrinter },
    { label: 'Waiting for NFC confirmation', description: 'The customer needs to confirm or publish their profile.', count: orderCounts?.awaiting_nfc, href: '/admin/orders?status=awaiting_nfc', Icon: FiClock },
    { label: 'In production', description: 'Follow up on cards already being made.', count: orderCounts?.in_production, href: '/admin/orders?status=in_production', Icon: FiPackage },
  ] as const
  const orderedRows = [
    ...rows.filter(row => (row.count ?? 0) > 0),
    ...rows.filter(row => !row.count),
  ]
  return <section className="workshop-queue" aria-labelledby="workshop-queue-title">
    <div className="workshop-queue-header">
      <div><h2 id="workshop-queue-title">Needs attention</h2><p>Pick a queue to see what to do next.</p></div>
      <Link href="/admin/orders">All orders <FiArrowRight aria-hidden="true" /></Link>
    </div>
    {orderCounts === null ? <p className="workshop-count-note">Order counts are unavailable here. You can still open each order queue.</p> : <p className="workshop-count-note">Order counts cover the latest 100 orders.</p>}
    <ul>{orderedRows.map(({ label, description, count, href, Icon }) => <li key={href}>
      <Link href={href}>
        <span className="workshop-queue-icon"><Icon aria-hidden="true" /></span>
        <span className="workshop-queue-copy"><strong>{label}</strong><small>{description}</small></span>
        {count === undefined ? null : <span className="workshop-count" data-active={count > 0}>{count}</span>}
        <FiArrowRight className="workshop-queue-arrow" aria-hidden="true" />
      </Link>
    </li>)}</ul>
  </section>
}

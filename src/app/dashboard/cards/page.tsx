import Link from 'next/link'
import { requireAuthenticatedAccount } from '@/lib/auth/account'
import { listPhysicalCards, listSavedCardDesigns } from '@/lib/cards/repository'
import { parseSavedCardDesign } from '@/lib/dashboard/saved-card'
import { SavedCardRenderer } from '../saved-card-renderer'
import styles from './cards.module.css'

export const dynamic = 'force-dynamic'

export default async function MyCardsPage() {
  const account = await requireAuthenticatedAccount()
  const [designs, physicalCards] = await Promise.all([
    listSavedCardDesigns(account.id),
    listPhysicalCards(account.id),
  ])

  return <main className={styles.page}>
    <header className={styles.header}>
      <div><p className={styles.kicker}>YOUR IQ CARD ACCOUNT</p><h1>My Cards</h1><p>Your saved designs and every card you own, together.</p></div>
      <Link className={styles.primary} href="/customize?new=1">Design another card</Link>
    </header>

    <section className={styles.section} aria-labelledby="physical-cards-heading">
      <div className={styles.sectionHeading}><div><p className={styles.kicker}>IN YOUR ACCOUNT</p><h2 id="physical-cards-heading">Physical cards <span>{physicalCards.length}</span></h2></div></div>
      {physicalCards.length ? <div className={styles.grid}>{physicalCards.map((card) => {
        const view = parseSavedCardDesign({ design_id: card.design_id ?? `IQD-${card.id.replaceAll('-', '').slice(0, 8)}`, payload: card.card_snapshot })
        return <article className={styles.card} key={card.id}>
          <div className={styles.preview}><SavedCardRenderer card={view} variant="compact" /></div>
          <p className={styles.kicker}>{card.acquisition_type === 'gifted' ? 'GIFTED CARD' : 'PURCHASED CARD'}</p>
          <h3>{card.printed_name || (card.acquisition_type === 'gifted' ? 'Your gifted IQ' : 'Your IQ Card')}</h3>
          <dl><div><dt>Finish</dt><dd>{card.material || 'Saved card finish'}</dd></div><div><dt>Status</dt><dd>{card.fulfillment_status.replaceAll('_', ' ')}</dd></div></dl>
          {card.design_id ? <Link className={styles.secondary} href={`/dashboard/orders/checkout?design=${encodeURIComponent(card.design_id)}`}>Order this design again</Link> : <Link className={styles.secondary} href="/customize?new=1">Design an additional card</Link>}
        </article>
      })}</div> : <div className={styles.empty}><h3>No physical cards yet</h3><p>When a gifted or purchased card is linked to your account, it will appear here.</p></div>}
    </section>

    <section className={styles.section} aria-labelledby="saved-designs-heading">
      <div className={styles.sectionHeading}><div><p className={styles.kicker}>READY WHEN YOU ARE</p><h2 id="saved-designs-heading">Saved designs <span>{designs.length}</span></h2></div></div>
      {designs.length ? <div className={styles.grid}>{designs.map((design) => {
        const view = parseSavedCardDesign(design)
        return <article className={styles.card} key={design.design_id}>
          <div className={styles.preview}><SavedCardRenderer card={view} variant="compact" /></div>
          <p className={styles.kicker}>SAVED DESIGN · {design.design_id}</p>
          <h3>{view.available ? view.engravedName || 'Untitled card' : 'Card design'}</h3>
          <dl><div><dt>Finish</dt><dd>{view.available ? view.material : 'Review design'}</dd></div><div><dt>Updated</dt><dd>{design.updated_at ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(new Date(design.updated_at)) : 'Saved'}</dd></div></dl>
          <div className={styles.actions}>
            <Link className={styles.secondary} href={`/customize?resume=1&design=${encodeURIComponent(design.design_id)}`}>Edit design</Link>
            <Link className={styles.primary} href={`/dashboard/orders/checkout?design=${encodeURIComponent(design.design_id)}`}>Select for purchase</Link>
          </div>
        </article>
      })}</div> : <div className={styles.empty}><h3>No saved designs yet</h3><p>Keep each card design here, then choose exactly which one you want to order.</p><Link className={styles.primary} href="/customize?new=1">Design your first card</Link></div>}
    </section>

    <p className={styles.note}><Link href="/dashboard">← Back to your account</Link><span>Checkout stays unavailable until payment and order processing are enabled.</span></p>
  </main>
}

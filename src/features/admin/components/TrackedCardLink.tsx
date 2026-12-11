'use client'

import { startTransition, useActionState, useEffect, useRef, useState } from 'react'
import { issueTrackedCardLink } from '@/app/actions/track-card'
import styles from './tracked-card-link.module.css'

type CardRef = { kind: 'order' | 'gift'; id: string }

export function TrackedCardLink(props: CardRef) {
  return <ProgrammingLink key={props.kind + ':' + props.id} {...props} />
}

function ProgrammingLink({ kind, id }: CardRef) {
  const [state, prepare, pending] = useActionState(issueTrackedCardLink.bind(null, kind, id), {})
  const [copyStatus, setCopyStatus] = useState('')
  const requested = useRef(false)

  useEffect(() => {
    if (requested.current) return
    requested.current = true
    // Issue through the existing authorized, idempotent action, not during a GET.
    startTransition(() => prepare(new FormData()))
  }, [prepare])

  return <div className={styles.panel}>
    <p>Write this link to the chip when programming a new card. No need to rewrite cards already in use.</p>
    {state.url ? <div>
      <label>Link to write to the chip <input type="url" readOnly value={state.url} onFocus={event => event.currentTarget.select()} /></label>
      <button type="button" onClick={async () => {
        try {
          await navigator.clipboard.writeText(state.url!)
          setCopyStatus('NFC link copied.')
        } catch {
          setCopyStatus('Copy didn’t work. Select the link and copy it manually.')
        }
      }}>Copy NFC link</button>
      {copyStatus ? <p role="status">{copyStatus}</p> : null}
    </div> : null}
    {!state.url && (pending || !state.error) ? <p role="status">Preparing NFC link…</p> : null}
    {!pending && state.error ? <>
      <p role="alert">{state.error}</p>
      <button type="button" onClick={() => startTransition(() => prepare(new FormData()))}>Try again</button>
    </> : null}
  </div>
}

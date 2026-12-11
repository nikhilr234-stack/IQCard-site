'use client'

import { useActionState, useState } from 'react'
import { issueTrackedCardLink } from '@/app/actions/track-card'

export function TrackedCardLink({ kind, id }: { kind: 'order' | 'gift'; id: string }) {
  const [state, action, pending] = useActionState(issueTrackedCardLink.bind(null, kind, id), {})
  const [copied, setCopied] = useState(false)
  return <div>
    <p>For a new card, write the tracked link to the NFC tag. Leave already-programmed cards as they are.</p>
    <form action={action}><button type="submit" disabled={pending}>{pending ? 'Preparing…' : 'Get tracked NFC link'}</button></form>
    {state.error ? <p role="alert">{state.error}</p> : null}
    {state.url ? <div><label>Tracked NFC link <input aria-label="Tracked NFC link" readOnly value={state.url} onFocus={event => event.currentTarget.select()} /></label>
      <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(state.url!); setCopied(true) } catch { setCopied(false) } }}>{copied ? 'Copied' : 'Copy link'}</button>
    </div> : null}
  </div>
}

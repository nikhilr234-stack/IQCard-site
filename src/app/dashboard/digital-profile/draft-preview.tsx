'use client'

import { useEffect, useRef } from 'react'
import { PublicProfile } from '@/components/public-profile'
import { trapDialogFocus } from '@/lib/browser/focus-trap'
import type { Profile, CoverPresentation } from '@/lib/profile/types'

export function DraftPreview({ profile, presentation, returnFocusTo, onClose }: { profile: Profile; presentation: CoverPresentation; returnFocusTo: HTMLElement | null; onClose: () => void }) {
  const dialog = useRef<HTMLElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    close.current?.focus()
    return () => {
      document.body.style.overflow = overflow
      queueMicrotask(() => returnFocusTo?.focus())
    }
  }, [returnFocusTo])
  return <section className="digital-draft-preview" ref={dialog} role="dialog" aria-modal="true" aria-label="Full preview of your unsaved draft" onKeyDown={(event) => {
    if (event.key === 'Escape') onClose()
    else if (dialog.current) trapDialogFocus(dialog.current, event)
  }}>
    <div data-draft-preview-content><PublicProfile profile={profile} presentation={presentation} preview /></div>
    <footer className="digital-draft-preview-toolbar">
      <span>Private preview</span>
      <button type="button" ref={close} onClick={onClose} aria-label="Close full preview">Back to editing</button>
    </footer>
  </section>
}

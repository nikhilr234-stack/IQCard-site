/** @vitest-environment jsdom */

import { act, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { TrackedCardLink } from './TrackedCardLink'

const { issueTrackedCardLink } = vi.hoisted(() => ({ issueTrackedCardLink: vi.fn() }))
vi.mock('@/app/actions/track-card', () => ({ issueTrackedCardLink }))
;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('default NFC programming link', () => {
  it.each(['order', 'gift'] as const)('prepares and shows the tracked link for a new %s without clicking', async kind => {
    const host = document.createElement('div')
    const root = createRoot(host)
    const url = 'https://preview.example/t/example'
    issueTrackedCardLink.mockReset().mockResolvedValue({ url })
    try {
      await act(async () => root.render(<StrictMode><TrackedCardLink kind={kind} id="new-card" /></StrictMode>))
      expect(issueTrackedCardLink).toHaveBeenCalledOnce()
      expect(issueTrackedCardLink.mock.calls[0]?.slice(0, 2)).toEqual([kind, 'new-card'])
      expect(host.querySelector('input')?.value).toBe(url)
      expect(host.querySelector('button')?.textContent).toBe('Copy NFC link')
      expect(host.querySelector('a')).toBeNull()
    } finally {
      await act(async () => root.unmount())
    }
  })

  it('offers a retry without substituting a non-tracked link', async () => {
    const host = document.createElement('div')
    const root = createRoot(host)
    issueTrackedCardLink.mockReset().mockResolvedValueOnce({ error: 'Could not prepare NFC link.' }).mockResolvedValueOnce({ url: 'https://preview.example/t/retried' })
    try {
      await act(async () => root.render(<TrackedCardLink kind="gift" id="retry-card" />))
      expect(host.querySelector('[role=alert]')?.textContent).toBe('Could not prepare NFC link.')
      expect(host.querySelector('input, a')).toBeNull()
      await act(async () => host.querySelector('button')?.click())
      expect(host.querySelector('input')?.value).toBe('https://preview.example/t/retried')
    } finally {
      await act(async () => root.unmount())
    }
  })
})

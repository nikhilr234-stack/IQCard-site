/** @vitest-environment jsdom */

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { GiftCreateForm } from './GiftCreateForm'

vi.mock('@/app/actions/gifts', () => ({
  createGift: async () => ({ ok: true, name: 'Gift Recipient', slug: 'gift', profileId: 'gift-card', url: 'https://example.com/gift' }),
}))
vi.mock('@/app/actions/track-card', () => ({
  issueTrackedCardLink: async () => ({ url: 'https://example.com/t/gift-card' }),
}))
;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

it('puts the NFC programming link on the gift ready screen, separate from the sharing link', async () => {
  const host = document.createElement('div')
  const root = createRoot(host)
  try {
    await act(async () => root.render(<GiftCreateForm />))
    await act(async () => host.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    expect(host.querySelector('h1')?.textContent).toBe('Gift ready')
    expect(host.querySelector('input[readonly]')?.getAttribute('value')).toBe('https://example.com/t/gift-card')
    expect([...host.querySelectorAll('button')].map(b => b.textContent)).toEqual(['Copy NFC link', 'Copy profile link'])
  } finally {
    await act(async () => root.unmount())
  }
})

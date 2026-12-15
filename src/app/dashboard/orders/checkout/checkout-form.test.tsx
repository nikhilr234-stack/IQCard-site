/** @vitest-environment jsdom */

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const routerPush = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: routerPush }) }))
vi.mock('next/script', () => ({ default: () => null }))

import { CheckoutForm } from './checkout-form'

;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const savedCard = { schemaVersion: '1.0', configuration: { material: 'Walnut', identity: { name: 'Sample Person', tone: 'dark', composition: 'signature' }, backLayout: 'pure' } }
const order = {
  id: 'order-local-1', number: 'IQ-261003-000001', phone: '+919000000000', paymentStatus: 'pending', quotePending: false, deliveryLocked: false,
  shippingAddress: { recipientName: 'Sample Person', line1: '1 Main Road', line2: '', locality: 'Town', city: 'Pune', state: 'MH', postalCode: '411001', country: 'IN' },
  cardSubtotalPaise: 79900, shippingPaise: 12500, taxPaise: 0, totalPaise: 92400,
}

describe('CheckoutForm payment confirmation', () => {
  let host: HTMLDivElement
  let root: Root
  let fetchMock: ReturnType<typeof vi.fn>
  let razorpayOpen: ReturnType<typeof vi.fn>
  let paymentConstructor: ReturnType<typeof vi.fn>

  beforeEach(async () => {
    sessionStorage.clear()
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    razorpayOpen = vi.fn()
    paymentConstructor = vi.fn(() => ({ open: razorpayOpen }))
    Object.defineProperty(window, 'Razorpay', { configurable: true, value: paymentConstructor })
    fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'PATCH') return new Response(JSON.stringify({ ok: true, phone: order.phone, shippingAddress: order.shippingAddress }), { status: 200 })
      if (!init?.method) return new Response(JSON.stringify({ ok: false }), { status: 404 })
      return new Response(JSON.stringify({
        ok: true,
        order,
        payment: { keyId: 'rzp_test_public', orderId: 'order_test123', amountPaise: 92400, currency: 'INR' },
      }), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)
    await act(async () => root.render(<CheckoutForm designId="IQD-ABC123" payload={savedCard} checkoutEnabled />))
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)) })
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it('shows the exact total before opening the payment modal', async () => {
    expect(host.textContent).toContain('Request delivery quote')
    expect(host.textContent).not.toContain('₹924.00')
    const form = host.querySelector('form')
    if (!form) throw new Error('Checkout form was not rendered')

    await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))

    expect(fetchMock).toHaveBeenCalledWith('/api/orders', expect.objectContaining({ method: 'POST' }))
    expect(host.textContent).toContain('Total to pay₹924.00')
    expect(host.textContent).toContain('Pay ₹924.00 securely')
    expect(paymentConstructor).not.toHaveBeenCalled()

    const payButton = [...host.querySelectorAll('button')].find((button) => button.textContent?.includes('Pay ₹924.00'))
    if (!payButton) throw new Error('Review-total payment button was not rendered')
    await act(async () => payButton.click())
    expect(paymentConstructor).toHaveBeenCalledOnce()
    expect(razorpayOpen).toHaveBeenCalledOnce()
  })

  it('accepts a delivery request while payments are disabled', async () => {
    await act(async () => root.render(<CheckoutForm designId="IQD-ABC123" payload={savedCard} checkoutEnabled={false} />))
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, order: { ...order, quotePending: true }, payment: null }), { status: 200 }))
    expect(host.textContent).toContain('Online payment is unavailable right now.')
    expect(host.querySelector<HTMLButtonElement>('button')?.disabled).toBe(false)
    await act(async () => host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    expect(host.textContent).toContain('Check delivery quote')
    expect(host.textContent).not.toContain('Pay ₹')
    expect(paymentConstructor).not.toHaveBeenCalled()
  })

  it('shows the frozen order design when an edited card is reopened', async () => {
    const snapshot = { ...savedCard, configuration: { ...savedCard.configuration, material: 'Graphite', identity: { name: 'Ordered Name', tone: 'dark', composition: 'signature' } } }
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true, order: { ...order, cardSnapshot: snapshot } }), { status: 200 }))
    await act(async () => root.render(<CheckoutForm key="resume" designId="IQD-ABC123" payload={savedCard} checkoutEnabled />))
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    expect(host.textContent).toContain('Ordered Name')
    expect(host.textContent).toContain('graphite IQ Card')
    expect(host.textContent).not.toContain('Sample Person')
  })
  it('can start another checkout for the same design without reusing a paid order', async () => {
    const key = sessionStorage.getItem('iqcard:order-request:IQD-ABC123')
    expect(key).toBeTruthy()
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, order: { ...order, paymentStatus: 'paid' } }), { status: 200 }))
    await act(async () => root.render(<CheckoutForm key="completed" designId="IQD-ABC123" payload={savedCard} checkoutEnabled />))

    expect(host.textContent).toContain('View order status')
    const restart = [...host.querySelectorAll('button')].find(button => button.textContent === 'Start another order')
    expect(restart?.disabled).toBe(false)
    await act(async () => restart!.click())
    expect(sessionStorage.getItem('iqcard:order-request:IQD-ABC123')).not.toBe(key)
    expect(host.querySelector('fieldset')?.disabled).toBe(false)
    expect(host.textContent).toContain('Request delivery quote')
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
    expect(paymentConstructor).not.toHaveBeenCalled()

    await act(async () => host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')
    expect(JSON.parse(String(post?.[1]?.body)).requestKey).toBe(sessionStorage.getItem('iqcard:order-request:IQD-ABC123'))
  })

  it('keeps the same checkout available for a pending order', async () => {
    const key = sessionStorage.getItem('iqcard:order-request:IQD-ABC123')
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true, order }), { status: 200 }))
    await act(async () => root.render(<CheckoutForm key="pending" designId="IQD-ABC123" payload={savedCard} checkoutEnabled />))
    expect(host.textContent).toContain('Review total and prepare payment')
    expect(host.textContent).not.toContain('Start another order')
    expect(sessionStorage.getItem('iqcard:order-request:IQD-ABC123')).toBe(key)
  })

  it('requires saving delivery corrections before opening payment for the same order', async () => {
    const form = host.querySelector('form')!
    await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    const correct = [...host.querySelectorAll('button')].find(button => button.textContent === 'Correct delivery details')!
    await act(async () => correct.click())
    expect(host.querySelector('fieldset')?.disabled).toBe(false)
    expect(host.textContent).not.toContain('Pay ₹924.00 securely')
    await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    expect(fetchMock).toHaveBeenCalledWith('/api/orders/order-local-1', expect.objectContaining({ method: 'PATCH' }))
    expect(host.querySelector('fieldset')?.disabled).toBe(true)
    expect(host.textContent).toContain('Pay ₹924.00 securely')
    expect(paymentConstructor).not.toHaveBeenCalled()
  })

  it('freezes delivery corrections until PATCH completes and displays the saved response', async () => {
    const form = host.querySelector('form')!
    await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    await act(async () => [...host.querySelectorAll('button')].find(button => button.textContent === 'Correct delivery details')!.click())
    let finish!: (value: Response) => void
    fetchMock.mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve }))
    await act(async () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    expect(host.querySelector('fieldset')?.disabled).toBe(true)
    const cancel = [...host.querySelectorAll('button')].find(button => button.textContent === 'Cancel correction')!
    expect(cancel.disabled).toBe(true)
    await act(async () => finish(new Response(JSON.stringify({ ok: true, phone: '+919111111111', shippingAddress: { ...order.shippingAddress, line1: '2 Corrected Road' } }), { status: 200 })))
    expect([...host.querySelectorAll('input')].some(input => input.value === '2 Corrected Road')).toBe(true)
    expect([...host.querySelectorAll('input')].some(input => input.value === '+919111111111')).toBe(true)
  })

})

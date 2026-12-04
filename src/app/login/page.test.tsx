import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/auth/account', () => ({ getCurrentAccount: async () => null }))
vi.mock('@/app/actions/auth', () => ({ requestMagicLink: vi.fn() }))
import LoginPage from './page'

describe('Login page', () => {
  it('preserves the safe return path when requesting another magic link', async () => {
    const page = await LoginPage({ searchParams: Promise.resolve({ sent: '1', next: '/dashboard/orders/checkout' }) })
    const html = renderToStaticMarkup(page)
    expect(html).toContain('href="/login?next=%2Fdashboard%2Forders%2Fcheckout"')
  })

  it('places the login form before the decorative mobile card', async () => {
    const html = renderToStaticMarkup(await LoginPage({ searchParams: Promise.resolve({}) }))
    expect(html.indexOf('id="email"')).toBeGreaterThan(0)
    expect(html.indexOf('class="mobile-card"')).toBeGreaterThan(html.indexOf('id="email"'))
  })
})

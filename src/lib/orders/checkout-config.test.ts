import { describe, expect, it } from 'vitest'
import { getOrderCheckoutConfig, isRazorpayWebhookAvailable } from './checkout-config'

const sandbox = {
  IQCARD_COMMERCE_ENABLED: 'true',
  IQCARD_COMMERCE_MODE: 'test',
  RAZORPAY_KEY_ID: 'rzp_test_public',
  RAZORPAY_KEY_SECRET: 'secret',
  RAZORPAY_WEBHOOK_SECRET: 'webhook-secret',
  IQCARD_SHIPPING_PAISE: '12500',
  IQCARD_TAX_PAISE: '0',
  VERCEL_ENV: 'preview',
}

const live = {
  ...sandbox,
  IQCARD_COMMERCE_MODE: 'live',
  RAZORPAY_KEY_ID: 'rzp_live_public',
  VERCEL_ENV: 'production',
}

describe('paid checkout configuration', () => {
  it('accepts live credentials only in production behind explicit enablement', () => {
    expect(getOrderCheckoutConfig(live)).toMatchObject({
      ready: true,
      config: { mode: 'live', keyId: 'rzp_live_public', shippingPaise: 12_500, taxPaise: 0 },
    })
    expect(getOrderCheckoutConfig({ ...live, IQCARD_COMMERCE_ENABLED: 'false' })).toMatchObject({ ready: false, reason: 'disabled' })
    expect(getOrderCheckoutConfig({ ...live, VERCEL_ENV: 'preview' })).toMatchObject({ ready: false })
    expect(getOrderCheckoutConfig({ ...live, RAZORPAY_KEY_ID: 'rzp_test_wrong' })).toMatchObject({ ready: false })
    expect(isRazorpayWebhookAvailable(live)).toBe(true)
    expect(isRazorpayWebhookAvailable({ ...live, IQCARD_COMMERCE_ENABLED: 'false' })).toBe(true)
  })

  it('is disabled unless explicitly configured', () => {
    expect(getOrderCheckoutConfig({})).toMatchObject({ ready: false, reason: 'disabled' })
  })

  it('accepts an explicit sandbox configuration outside production', () => {
    expect(getOrderCheckoutConfig(sandbox)).toMatchObject({
      ready: true,
      config: { mode: 'test', keyId: 'rzp_test_public', shippingPaise: 12_500, taxPaise: 0 },
    })
  })

  it.each([
    ['live mode with test key', { ...sandbox, IQCARD_COMMERCE_MODE: 'live' }],
    ['live key', { ...sandbox, RAZORPAY_KEY_ID: 'rzp_live_secret' }],
    ['production deployment', { ...sandbox, VERCEL_ENV: 'production' }],
    ['missing tax', { ...sandbox, IQCARD_TAX_PAISE: undefined }],
    ['fractional shipping', { ...sandbox, IQCARD_SHIPPING_PAISE: '12.5' }],
    ['unsafe total', { ...sandbox, IQCARD_SHIPPING_PAISE: '9007199254740991' }],
  ])('refuses %s', (_label, environment) => {
    expect(getOrderCheckoutConfig(environment)).toMatchObject({ ready: false })
  })

  it('allows already-configured sandbox webhook callbacks even when checkout is disabled', () => {
    expect(isRazorpayWebhookAvailable({
      ...sandbox,
      IQCARD_COMMERCE_ENABLED: undefined,
    })).toBe(true)
  })

  it('does not accept test credentials in production webhooks', () => {
    expect(isRazorpayWebhookAvailable({ ...sandbox, VERCEL_ENV: 'production' })).toBe(false)
  })
})

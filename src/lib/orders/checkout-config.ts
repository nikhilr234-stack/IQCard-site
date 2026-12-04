export type OrderCheckoutConfig = Readonly<{
  mode: 'test' | 'live'
  keyId: string
  keySecret: string
  webhookSecret: string
  shippingPaise: number
  taxPaise: number
}>

export type OrderCheckoutAvailability =
  | { ready: true; config: OrderCheckoutConfig }
  | { ready: false; reason: 'disabled' | 'sandbox-only' | 'preview-only' | 'configuration' }

function paise(value: string | undefined): number | null {
  if (!value || !/^(0|[1-9]\d*)$/.test(value.trim())) return null
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) ? parsed : null
}

function paymentMode(environment: Record<string, string | undefined>): 'test' | 'live' | null {
  const mode = environment.IQCARD_COMMERCE_MODE
  const key = environment.RAZORPAY_KEY_ID?.trim()
  // Prevent cross-environment charging: preview accepts only sandbox, production only live.
  if (mode === 'test' && environment.VERCEL_ENV !== 'production' && /^rzp_test_[A-Za-z0-9]+$/.test(key ?? '')) return 'test'
  if (mode === 'live' && environment.VERCEL_ENV === 'production' && /^rzp_live_[A-Za-z0-9]+$/.test(key ?? '')) return 'live'
  return null
}

function validatedCredentials(environment: Record<string, string | undefined>) {
  const mode = paymentMode(environment)
  const keySecret = environment.RAZORPAY_KEY_SECRET?.trim()
  const webhookSecret = environment.RAZORPAY_WEBHOOK_SECRET?.trim()
  if (!mode || !keySecret || !webhookSecret) return null
  return { mode, keyId: environment.RAZORPAY_KEY_ID!.trim(), keySecret, webhookSecret }
}

export function getOrderCheckoutConfig(environment: Record<string, string | undefined> = process.env): OrderCheckoutAvailability {
  if (environment.IQCARD_COMMERCE_ENABLED !== 'true') return { ready: false, reason: 'disabled' }
  const credentials = validatedCredentials(environment)
  if (!credentials) return { ready: false, reason: environment.VERCEL_ENV === 'production' ? 'preview-only' : 'sandbox-only' }
  const shippingPaise = paise(environment.IQCARD_SHIPPING_PAISE)
  const taxPaise = paise(environment.IQCARD_TAX_PAISE)
  if (shippingPaise === null || taxPaise === null || !Number.isSafeInteger(79_900 + shippingPaise + taxPaise)) {
    return { ready: false, reason: 'configuration' }
  }
  return { ready: true, config: { ...credentials, shippingPaise, taxPaise } }
}

// Webhook callbacks remain available when checkout is paused, so already paid orders can settle.
export function isRazorpayWebhookAvailable(environment: Record<string, string | undefined> = process.env): boolean {
  return validatedCredentials(environment) !== null
}

export function getRazorpayWebhookSecret(environment: Record<string, string | undefined> = process.env): string | null {
  return validatedCredentials(environment)?.webhookSecret ?? null
}

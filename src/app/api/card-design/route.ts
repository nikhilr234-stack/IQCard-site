import { NextResponse, type NextRequest } from 'next/server'
import { getCurrentAccount } from '@/lib/auth/account'
import { getSavedCardDesign, listSavedCardDesigns, saveOwnedCardDesign } from '@/lib/cards/repository'
import { canonicalizeCardPayload } from '@/lib/customizer/card-configuration'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'private, no-store' }

export async function GET(request: NextRequest) {
  try {
    const account = await getCurrentAccount()
    if (!account) return NextResponse.json({ error: 'Sign in to view your saved card.' }, { status: 401, headers })
    const requested = request.nextUrl.searchParams.get('design')
    const designs = requested
      ? [await getSavedCardDesign(account.id, requested)].filter((row): row is NonNullable<typeof row> => Boolean(row))
      : await listSavedCardDesigns(account.id)
    const saved = designs.find((row) => canonicalizeCardPayload(row.payload))
    const card = saved && canonicalizeCardPayload(saved.payload)
    if (!saved || !card) {
      return NextResponse.json({ error: 'Your saved card could not be found. Return to your dashboard.' }, { status: 404, headers })
    }
    return NextResponse.json({ id: saved.design_id, configuration: card.configuration }, { headers })
  } catch {
    return NextResponse.json({ error: 'Your saved card is temporarily unavailable. Please try again.' }, { status: 503, headers })
  }
}

export async function PUT(request: NextRequest) {
  if (request.headers.get('origin') !== request.nextUrl.origin) return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403, headers })
  try {
    const account = await getCurrentAccount()
    if (!account) return NextResponse.json({ error: 'Sign in to save your card.' }, { status: 401, headers })
    let body: { id?: unknown; payload?: unknown }
    try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid card design.' }, { status: 400, headers }) }
    const card = canonicalizeCardPayload(body?.payload)
    if (typeof body?.id !== 'string' || !card) return NextResponse.json({ error: 'Invalid card design.' }, { status: 400, headers })
    const existing = await getSavedCardDesign(account.id, body.id)
    if (!existing) return NextResponse.json({ error: 'Your saved card could not be found.' }, { status: 404, headers })
    const saved = await saveOwnedCardDesign(account.id, body.id, card)
    return NextResponse.json({ id: saved.design_id, configuration: card.configuration }, { headers })
  } catch {
    return NextResponse.json({ error: 'Your dashboard card could not be saved. Please try again.' }, { status: 503, headers })
  }
}

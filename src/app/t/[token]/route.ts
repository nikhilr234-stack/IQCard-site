import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'
type Context = { params: Promise<{ token: string }> }
const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow' }
const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i

function deviceFor(agent: string) {
  if (/iPhone|iPod/i.test(agent)) return 'iPhone'
  if (/Android/i.test(agent)) return 'Android'
  return agent && /Mozilla|Safari|Chrome|AppleWebKit|iPad/i.test(agent) ? 'Other' : 'Unknown'
}

async function redirect(request: Request, { params }: Context, count: boolean) {
  const { token } = await params
  if (!uuid.test(token)) return new Response(null, { status: 404, headers })
  try {
    const database = createAdminClient()
    const { data: slug, error } = await database.rpc('resolve_iq_tracked_card', { p_token: token })
    if (error) return new Response('Temporarily unavailable', { status: 503, headers })
    if (typeof slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return new Response(null, { status: 404, headers })
    const agent = request.headers.get('user-agent') ?? ''
    const purpose = [request.headers.get('purpose'), request.headers.get('sec-purpose')].join(' ')
    if (count && !/prefetch|preview|prerender/i.test(purpose) && !/bot|crawler|spider|preview|headless/i.test(agent)) {
      try {
        const result = await database.rpc('record_iq_tracked_tap', { p_token: token, p_device: deviceFor(agent) })
        if (result.error) console.error('Tracked card event could not be recorded')
      } catch { console.error('Tracked card event could not be recorded') }
    }
    return new Response(null, { status: 307, headers: { ...headers, Location: new URL('/' + slug, request.url).href } })
  } catch {
    return new Response('Temporarily unavailable', { status: 503, headers })
  }
}

export function GET(request: Request, context: Context) { return redirect(request, context, true) }
export function HEAD(request: Request, context: Context) { return redirect(request, context, false) }

import { getCurrentAccount } from '@/lib/auth/account'
import { createAdminClient } from '@/lib/supabase/admin'
import { normalizePresentation } from '@/lib/profile/presentation'

export const dynamic = 'force-dynamic'

const privateHeaders = {
  'Cache-Control': 'private, no-store, max-age=0',
  'Content-Security-Policy': "default-src 'none'; sandbox",
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
}
const notFound = () => new Response('Not found', { status: 404, headers: privateHeaders })

export async function GET(request: Request) {
  const account = await getCurrentAccount()
  if (account?.role !== 'admin') return notFound()
  const params = new URL(request.url).searchParams
  const clientId = params.get('clientId')
  const asset = params.get('asset')
  if (!clientId || !['portrait', 'cover'].includes(asset ?? '')) return notFound()

  const admin = createAdminClient()
  const { data: profile, error } = await admin.from('profiles').select('id,owner_id,photo_path').eq('owner_id', clientId).maybeSingle()
  if (error || !profile) return notFound()
  const { data: settings, error: settingsError } = await admin.from('profile_presentations').select('draft').eq('profile_id', profile.id).maybeSingle()
  if (settingsError) return notFound()
  const { cover, template } = normalizePresentation({ draft: settings?.draft }).draft
  const path = asset === 'cover' ? cover.coverPath : (template === 'cover' ? cover.photoPathOverride : null) || profile.photo_path
  if (typeof path !== 'string' || path.length > 1024 || /[\\\u0000-\u001f\u007f]/u.test(path)) return notFound()
  const segments = path.split('/')
  // The Storage SDK embeds object keys in a URL; disallow encoded segments and
  // delimiters so URL normalization cannot escape the checked owner directory.
  if (segments.some((part) => !/^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(part))) return notFound()
  const gift = segments.length === 3 && segments[0] === 'gift' && segments[1] === profile.id
  if (!gift && (segments.length < 2 || segments[0] !== profile.owner_id)) return notFound()
  const bucket = gift ? 'gift-media' : asset === 'cover' ? 'profile-covers' : 'profile-images'
  const { data, error: mediaError } = await admin.storage.from(bucket).download(path)
  if (mediaError || !data || !['image/jpeg', 'image/png', 'image/webp'].includes(data.type)) return notFound()
  return new Response(data, { headers: { ...privateHeaders, 'Content-Type': data.type, 'Content-Disposition': 'inline' } })
}

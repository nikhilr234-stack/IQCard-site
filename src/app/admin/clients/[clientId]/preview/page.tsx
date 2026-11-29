import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PublicProfile } from '@/components/public-profile'
import { getAdminProfilePreview } from '@/lib/admin/profile-preview'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Review profile · IQ Card', robots: { index: false, follow: false } }

export default async function AdminProfilePreviewPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params
  const preview = await getAdminProfilePreview(clientId)
  if (!preview) notFound()
  return <div className="preview-shell"><div className="preview-toolbar"><Link href="/admin">Back to approvals</Link><span>Admin preview · {preview.profile.status === 'published' ? 'Live profile' : 'Not live yet'}</span></div><PublicProfile {...preview} preview /></div>
}

import { getAdminEngagement } from '@/lib/analytics/admin-engagement'
import { AdminDashboard, type AdminDashboardActions } from '@/features/admin/AdminDashboard'
import type { OnboardInput } from '@/features/admin/components/AddClientPanel'
import { getVerifiedCurrentAccount, requireAdminAccount } from '@/lib/auth/account'
import { listAdminWorkshopCounts } from '@/lib/orders/repository'
import { listAdminClients } from '@/lib/admin/repository'
import { adminActionMessage } from '@/lib/admin/messages'
import { onboardClient, resendClientInvite, setClientPublicationForClient, updateClientSegment } from '@/app/actions/admin'

export const dynamic = 'force-dynamic'

type AdminPageProps = {
  searchParams: Promise<{ error?: string }>
}

function actionFormData(values: Record<string, string>) {
  const formData = new FormData()
  for (const [key, value] of Object.entries(values)) formData.set(key, value)
  return formData
}

async function onboardDashboardClient(input: OnboardInput) {
  'use server'
  await onboardClient(actionFormData({ email: input.email, full_name: input.name, segment: input.segment }))
}

async function publishDashboardClient(clientId: string) {
  'use server'
  await setClientPublicationForClient(actionFormData({ client_id: clientId, status: 'published' }))
}

async function unpublishDashboardClient(clientId: string) {
  'use server'
  await setClientPublicationForClient(actionFormData({ client_id: clientId, status: 'draft' }))
}

async function resendDashboardClient(clientId: string) {
  'use server'
  await resendClientInvite(actionFormData({ client_id: clientId }))
}

async function updateDashboardClientSegment(clientId: string, segment: string) {
  'use server'
  await updateClientSegment(actionFormData({ client_id: clientId, segment }))
}

const actions: AdminDashboardActions = {
  onOnboard: onboardDashboardClient,
  onPublish: publishDashboardClient,
  onUnpublish: unpublishDashboardClient,
  onResend: resendDashboardClient,
  onSegmentChange: updateDashboardClientSegment,
}

export default async function AdminPage({ searchParams }: AdminPageProps) {
  const params = await searchParams
  const admin = await requireAdminAccount()
  const [clients, verifiedAdmin] = await Promise.all([
    listAdminClients(),
    (async () => {
      try {
        const verified = await getVerifiedCurrentAccount()
        return verified?.role === 'admin' && verified.id === admin.id
      } catch {
        return false
      }
    })(),
  ])

  const [orderCounts, engagement] = verifiedAdmin ? await Promise.all([listAdminWorkshopCounts().catch(() => null), getAdminEngagement()]) : [null, null]

  return <AdminDashboard engagement={engagement} clients={clients} actions={actions} orderCounts={orderCounts} initialNotice={adminActionMessage(params.error) ?? ''} />
}

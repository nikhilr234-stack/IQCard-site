import { createAdminClient } from '@/lib/supabase/admin'

const tapDevices = ['iPhone', 'Android', 'Other', 'Unknown'] as const
type Ranked = { id: string; name: string; count: number; label?: string }
export type AdminEngagement = {
  viewsAvailable: boolean
  daily: { day: string; views: number; taps: number }[]
  cards: Ranked[]
  profiles: Ranked[]
  devices: Partial<Record<typeof tapDevices[number], number>>
}

export async function getAdminEngagement(): Promise<AdminEngagement | null> {
  try {
    const { data, error } = await createAdminClient().rpc('get_iq_admin_engagement')
    return !error && data && Array.isArray(data.daily) ? data as AdminEngagement : null
  } catch { return null }
}

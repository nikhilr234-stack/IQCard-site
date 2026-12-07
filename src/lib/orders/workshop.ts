import type { OrderRecord } from './repository'

export type WorkshopOrder = Pick<OrderRecord, 'payment_status' | 'fulfillment_status' | 'profile_id' | 'profileDestination'>
export type WorkshopStage = 'awaiting_nfc' | 'ready_to_print' | 'in_production'
export type WorkshopCounts = Record<WorkshopStage, number>

export function getWorkshopStage(order: WorkshopOrder): WorkshopStage | null {
  if (order.payment_status !== 'paid') return null
  if (order.fulfillment_status === 'in_production') return 'in_production'
  if (order.fulfillment_status !== 'awaiting_profile') return null
  return order.profile_id && order.profileDestination?.id === order.profile_id && order.profileDestination.status === 'published'
    ? 'ready_to_print' : 'awaiting_nfc'
}

export function getWorkshopCounts(orders: readonly WorkshopOrder[]): WorkshopCounts {
  const counts: WorkshopCounts = { awaiting_nfc: 0, ready_to_print: 0, in_production: 0 }
  for (const order of orders) {
    const stage = getWorkshopStage(order)
    if (stage) counts[stage]++
  }
  return counts
}

import { expect, it } from 'vitest'
import { getWorkshopCounts, getWorkshopStage, type WorkshopOrder } from './workshop'

const awaiting: WorkshopOrder = { payment_status: 'paid', fulfillment_status: 'awaiting_profile' }
const confirmed: WorkshopOrder = { ...awaiting, profile_id: 'p', profileDestination: { id: 'p', slug: 'profile', status: 'published' } }

it('distinguishes a confirmed live NFC destination from every waiting case', () => {
  expect(getWorkshopStage(awaiting)).toBe('awaiting_nfc')
  expect(getWorkshopStage(confirmed)).toBe('ready_to_print')
  expect(getWorkshopStage({ ...confirmed, profileDestination: null })).toBe('awaiting_nfc')
  expect(getWorkshopStage({ ...confirmed, profileDestination: { id: 'p', slug: 'profile', status: 'draft' } })).toBe('awaiting_nfc')
  expect(getWorkshopStage({ ...confirmed, profile_id: 'other' })).toBe('awaiting_nfc')
})

it('excludes unpaid, refunded, and shipped orders from the active queues', () => {
  expect(getWorkshopCounts([awaiting, confirmed, { ...confirmed, fulfillment_status: 'in_production' }, { ...confirmed, payment_status: 'pending' }, { ...confirmed, payment_status: 'refunded' }, { ...confirmed, fulfillment_status: 'shipped' }]))
    .toEqual({ awaiting_nfc: 1, ready_to_print: 1, in_production: 1 })
})

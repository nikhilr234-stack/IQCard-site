import { describe, expect, it } from 'vitest'

import { calculateContrastRatio } from '@/lib/profile/design'
import { getDashboardPalette, getPhysicalCardSwatch } from './owner-palette'

describe('dashboard palette', () => {
  it('changes the canvas with either saved profile color and keeps accent text readable', () => {
    const warm = getDashboardPalette({ background: { color: '#D6B089', accent: '#FFCD60' } })
    const cold = getDashboardPalette({ background: { color: '#252139', accent: '#FFCD60' } })
    const blue = getDashboardPalette({ background: { color: '#252139', accent: '#42AFF2' } })

    expect(warm.canvas).not.toBe(cold.canvas)
    expect(blue.canvas).not.toBe(cold.canvas)
    for (const { canvas, glow, surface, accent } of [warm, cold, blue]) {
      for (const tint of [canvas, glow, surface, '#FFFFFF']) {
        expect(calculateContrastRatio(accent, tint)).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('normalizes invalid or missing saved colors without leaking them into styles', () => {
    const fallback = getDashboardPalette(undefined)
    expect(getDashboardPalette({ background: { color: 'red; position: fixed', accent: 'url(x)' } })).toEqual(fallback)
  })

  it('uses the custom card color before its material color and falls back neutrally', () => {
    expect(getPhysicalCardSwatch({ available: true, material: 'walnut', customColor: '#4679D2' })).toBe('#4679D2')
    expect(getPhysicalCardSwatch({ available: true, material: 'walnut', customColor: 'invalid' })).not.toBe(getPhysicalCardSwatch({ available: false }))
    expect(getPhysicalCardSwatch({ available: true, material: 'not-a-material', customColor: null })).toBe(getPhysicalCardSwatch({ available: false }))
  })
})

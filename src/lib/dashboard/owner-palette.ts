import { calculateContrastRatio, normalizeDesign } from '@/lib/profile/design'
import type { SavedCardViewModel } from './saved-card'

const PAPER = '#FAF9F6'
const INK = '#101014'

function mix(first: string, second: string, amount: number) {
  return '#' + [1, 3, 5].map((position) => {
    const a = Number.parseInt(first.slice(position, position + 2), 16)
    const b = Number.parseInt(second.slice(position, position + 2), 16)
    return Math.round(a * (1 - amount) + b * amount).toString(16).padStart(2, '0')
  }).join('').toUpperCase()
}

export function getDashboardPalette(savedDesign: unknown) {
  const { background } = normalizeDesign(savedDesign)
  const canvas = mix(mix(PAPER, background.color, .30), background.accent, .085)
  const glow = mix(canvas, background.accent, .18)
  const surface = mix(canvas, '#FFFFFF', .50)
  let accent = background.accent
  for (let step = 0; step < 10; step++) {
    if ([canvas, glow, surface, '#FFFFFF'].every((color) => calculateContrastRatio(accent, color) >= 4.5)) {
      return { canvas, glow, surface, accent }
    }
    accent = mix(accent, INK, .18)
  }
  return { canvas, glow, surface, accent: INK }
}

// These presentation swatches approximate the finishes in the card renderer;
// the existing saved design remains the source of truth for the card itself.
const MATERIAL_SWATCHES: Readonly<Record<string, string>> = {
  white: '#EBE9E3',
  black: '#181A1D',
  graphite: '#4A4C4D',
  terracotta: '#B66349',
  mustard: '#C89B38',
  oxblood: '#682D39',
  walnut: '#A8734C',
  'natural oak': '#D6B585',
  travertine: '#D0BDA2',
  concrete: '#B5B3AE',
  marble: '#E7E4DF',
  'ivory marble': '#E4DBCD',
  'oxidised steel': '#77726B',
}

type CardSwatchInput = { available: false } |
  Pick<Extract<SavedCardViewModel, { available: true }>, 'available' | 'material' | 'customColor'>

export function getPhysicalCardSwatch(card: CardSwatchInput) {
  if (!card.available) return '#D8D0C6'
  if (card.customColor && /^#[\da-f]{6}$/i.test(card.customColor)) return card.customColor.toUpperCase()
  return Object.hasOwn(MATERIAL_SWATCHES, card.material) ? MATERIAL_SWATCHES[card.material] : '#D8D0C6'
}

import { canonicalizeCardPayload } from '@/lib/customizer/card-configuration'

export type SavedDesign = { design_id: string; payload: Record<string, unknown> } | null
export type SavedCardViewModel = { available: false } | { available: true; designId: string; material: string; finish: string; engravedName: string; nameLayout: { align: string; scale: number; x: number; y: number }; logoPlacement: string | null; logoLayout: { align: string; scale: number; x: number; y: number }; logoDataUrl: string | null; composition: string; backLayout: string; nfcLabel: string; customColor: string | null; core: string | null }

export function readSavedAtelierCard(payload: Record<string, unknown>, allowLegacyMarble = false) {
  const configuration = payload.configuration as Record<string, unknown> | null
  if (allowLegacyMarble && configuration?.material === 'Marble') {
    // Reuse the current validator for every other field without rewriting the stored design.
    const card = canonicalizeCardPayload({ ...payload, configuration: { ...configuration, material: 'Ivory Marble' } })
    return card ? { ...card, configuration: { ...card.configuration, material: 'Marble' as const } } : null
  }
  return canonicalizeCardPayload(payload)
}

export function parseSavedCardDesign(savedDesign: SavedDesign, allowLegacyMarble = false): SavedCardViewModel {
  if (!savedDesign) return { available: false }
  const card = readSavedAtelierCard(savedDesign.payload, allowLegacyMarble)
  if (!card) return { available: false }
  return {
    available: true,
    designId: savedDesign.design_id,
    material: card.configuration.material.toLowerCase(),
    finish: card.configuration.craft,
    engravedName: card.configuration.identity.name,
    nameLayout: { align: card.configuration.identity.fineTune.align, scale: card.configuration.identity.fineTune.nameScale, x: card.configuration.identity.fineTune.x, y: card.configuration.identity.fineTune.y },
    logoPlacement: card.configuration.logo.align,
    logoLayout: { align: card.configuration.logo.align, scale: card.configuration.logo.scale, x: card.configuration.logo.x, y: card.configuration.logo.y },
    logoDataUrl: card.configuration.logo.mode === 'custom' ? card.configuration.logo.dataUrl : null,
    composition: card.configuration.identity.composition,
    backLayout: card.configuration.backLayout,
    nfcLabel: savedDesign.design_id,
    customColor: card.manufacturing.surfaces.front.customColor,
    core: card.configuration.core,
  }
}

export function selectExactSavedCardDesign(...candidates: SavedDesign[]): SavedDesign {
  return candidates.find((candidate) => parseSavedCardDesign(candidate).available) ?? null
}

export function hasExactSavedCardDesign(card: SavedCardViewModel): card is Extract<SavedCardViewModel, { available: true }> { return card.available }

// Viewing an already-claimed card is independent of new-account onboarding and checkout.
export function selectDashboardSavedCardDesign(...candidates: SavedDesign[]): SavedDesign {
  return candidates.find((candidate) => parseSavedCardDesign(candidate, true).available) ?? null
}

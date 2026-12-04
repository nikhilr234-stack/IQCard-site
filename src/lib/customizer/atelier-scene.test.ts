import { readFileSync } from 'node:fs'
// @ts-expect-error jsdom is a test runtime dependency.
import { JSDOM } from 'jsdom'
import { describe, expect, it, vi } from 'vitest'
// @ts-expect-error Browser modules served directly.
import * as persistence from '../../../public/customize/logo-persistence.mjs'
// @ts-expect-error Browser modules served directly.
import * as registration from '../../../public/customize/registration-validation.mjs'
// @ts-expect-error Browser modules served directly.
import * as inspection from '../../../public/customize/mobile-inspection.mjs'
// @ts-expect-error Browser modules served directly.
import * as savedDesign from '../../../public/customize/saved-design.mjs'
// @ts-expect-error Browser modules served directly.
import * as materialSurfaces from '../../../public/customize/material-surfaces.mjs'
const html = readFileSync('public/customize/index.html', 'utf8')
const config = { core: 'black', material: 'Ivory Marble', craft: 'engrave', customColor: null, backLayout: 'identity', identity: { name: 'Rohan Biligi', tone: 'light', composition: 'signature', fineTune: { align: 'right', nameScale: 1.2, x: 8, y: -4 } }, logo: { mode: 'iq', dataUrl: null, filename: null, mimeType: null, align: 'right', scale: 0.8, x: 12, y: 5 } }
async function scene(mode: string, success = true, saved: unknown = config, history: unknown[] = [], marker: string | null = null) {
  const dom = new JSDOM(html, { url: `https://iqcard.in/customize?${mode}=1&design=IQD-REAL`, runScripts: 'outside-only', pretendToBeVisual: true })
  const window = dom.window
  window.localStorage.setItem('iqcard.savedDesigns.v1', JSON.stringify(history))
  if (marker !== null) window.localStorage.setItem('iqcard.checkoutHandoff.v1', marker)
  Object.assign(window, persistence, registration, inspection, savedDesign, materialSurfaces)
  window.matchMedia = () => ({ matches: false, addEventListener() {} }) as unknown as MediaQueryList
  window.HTMLElement.prototype.scrollIntoView = () => {}
  window.HTMLElement.prototype.scrollTo = () => {}
  window.HTMLCanvasElement.prototype.getContext = (() => null) as typeof window.HTMLCanvasElement.prototype.getContext
  window.console.warn = () => {}
  window.fetch = async () => ({ ok: success, json: async () => ({ ok: success, sent: success, id: 'IQD-REAL', configuration: saved }) }) as Response
  window.loadOwnedAtelierDesign = (id: string) => savedDesign.loadOwnedAtelierDesign(id, window.fetch)
  const script = window.document.querySelector('script[type="module"]')!.textContent!
    .replace(/^\s*import .*;$/gm, '')
    .replace("await import('/customize/print-desk.mjs')", '({ mountPrintDesk: async () => {} })')
  const api = await window.eval(`(async () => { ${script}; return { current: JSON.parse(JSON.stringify(configuration)), confirmBuild, restoreSavedDesign, prepareSurface: PBRRenderer.prototype.prepareSurface, drawFrontDecal: PBRRenderer.prototype.drawFrontDecal, drawBackDecal: PBRRenderer.prototype.drawBackDecal }; })()`)
  return { dom, current: api.current, confirmBuild: api.confirmBuild, restoreSavedDesign: api.restoreSavedDesign, prepareSurface: api.prepareSurface, drawFrontDecal: api.drawFrontDecal, drawBackDecal: api.drawBackDecal }
}
describe('shared Atelier scene restore', () => {
  it.each(['preview', 'resume'])('hydrates %s without changing the stored design, then displays the IQ mark on the left', async mode => {
    const { dom, current } = await scene(mode)
    try {
      expect(current).toMatchObject(config)
      expect(dom.window.document.querySelector('#frontName')!.textContent).toBe('Rohan Biligi')
      const mark = dom.window.document.querySelector<HTMLElement>('.card-front .card-logo')!
      expect(mark.style.left).toBe('34px')
      expect(mark.style.right).toBe('auto')
      expect(dom.window.document.getElementById('iqCard')?.classList.contains('name-align-left')).toBe(true)
      if (mode === 'preview') expect(dom.window.localStorage.getItem('iqcard.savedDesigns.v1')).toBe('[]')
    } finally { dom.window.close() }
  })
  it('renders the original Marble surface and saved name without falling back to Walnut', async () => {
    const saved = { ...config, material: 'Marble', craft: 'deboss' }
    const { dom, current, prepareSurface } = await scene('preview', true, saved)
    try {
      expect(current).toMatchObject(saved)
      expect(dom.window.document.querySelector('#frontName')!.textContent).toBe(config.identity.name)
      expect(dom.window.document.documentElement.style.getPropertyValue('--material-base')).toContain('#f1f0ec')
      const getSurface = vi.fn()
      const renderer = { surfaceKey: 'walnut', surfaceRequest: 0, mount: dom.window.document.createElement('div'), surfaceMaps: { get: getSurface }, draw: vi.fn(), materialReady: Promise.resolve() }
      prepareSurface.call(renderer, current)
      await expect(renderer.materialReady).resolves.toBeNull()
      expect(renderer.mount.dataset.surfaceState).toBe('ready')
      expect(getSurface).not.toHaveBeenCalled()
    } finally { dom.window.close() }
  })

  it.each(['signature', 'editorial', 'centered', 'statement'])('draws both the IQ mark and name from the same left anchor in the %s layout', async composition => {
    const saved = { ...config, identity: { ...config.identity, composition } }
    const { dom, current, drawFrontDecal } = await scene('preview', true, saved)
    try {
      const artwork: { label: string; x: number; align: string }[] = []
      const ctx = { textAlign: '', setTransform: vi.fn(), clearRect: vi.fn(), save: vi.fn(), restore: vi.fn(),
        fillText(label: string, x: number) { artwork.push({ label, x, align: this.textAlign }) } }
      drawFrontDecal.call({ frontDecalCanvas: { width: 1600, height: 1000, getContext: () => ctx },
        applyCraftTextStyle: vi.fn(), drawLogo: (_ctx: unknown, _config: unknown, x: number, _y: number, _size: number, align: string) => artwork.push({ label: 'iq', x, align }) }, current)
      expect(artwork.find(mark => mark.label === config.identity.name)).toMatchObject({ align: 'left' })
      expect(artwork.find(mark => mark.label === 'iq')).toEqual({ label: 'iq', x: 105, align: 'left' })
      expect(current.logo.align).toBe('right')
    } finally { dom.window.close() }
  })

  it('keeps the IQ mark left on both branded faces even when a saved custom logo was anchored left', async () => {
    const saved = { ...config, backLayout: 'custom', logo: { ...config.logo, mode: 'custom', dataUrl: 'data:image/png;base64,aGVsbG8=', filename: 'mark.png', mimeType: 'image/png', align: 'left' } }
    const { dom, current, drawFrontDecal, drawBackDecal } = await scene('preview', true, saved)
    try {
      const document = dom.window.document
      expect(document.querySelector<HTMLElement>('.card-front .card-logo')!.style.display).not.toBe('none')
      expect(document.querySelector<HTMLElement>('.card-front .card-logo')!.style.left).toBe('34px')
      expect(document.getElementById('customLogoPreview')!.style.right).toBe('34px')
      expect(document.getElementById('backIq')!.style.display).toBe('block')
      const artwork: { mode: string; x: number; align: string }[] = []
      const ctx = { setTransform: vi.fn(), clearRect: vi.fn(), save: vi.fn(), restore: vi.fn(), fillText: vi.fn() }
      const canvas = { width: 1600, height: 1000, getContext: () => ctx }
      const renderer = { frontDecalCanvas: canvas, backDecalCanvas: canvas, applyCraftTextStyle: vi.fn(),
        drawLogo: (_ctx: unknown, card: typeof saved, x: number, _y: number, _size: number, align: string) => artwork.push({ mode: card.logo.mode, x, align }) }
      drawFrontDecal.call(renderer, current)
      drawBackDecal.call(renderer, current)
      expect(artwork).toEqual([
        { mode: 'iq', x: 105, align: 'left' }, { mode: 'custom', x: 1490, align: 'right' },
        { mode: 'iq', x: 105, align: 'left' }, { mode: 'custom', x: 1490, align: 'right' },
      ])
      expect(current.logo.align).toBe('left')
    } finally { dom.window.close() }
  })

  it('leaves historical print placement intact but renders new, marked print artwork on the left', async () => {
    const { dom, drawFrontDecal } = await scene('print')
    try {
      const ctx = { setTransform: vi.fn(), clearRect: vi.fn(), save: vi.fn(), restore: vi.fn(), fillText: vi.fn() }
      const marks: unknown[][] = []
      const renderer = { frontDecalCanvas: { width: 1600, height: 1000, getContext: () => ctx }, applyCraftTextStyle: vi.fn(),
        drawLogo: (_ctx: unknown, _configuration: unknown, x: number, _y: number, _size: number, align: string) => marks.push([x, align]) }
      drawFrontDecal.call(renderer, { ...config, step: 'final' })
      drawFrontDecal.call(renderer, { ...config, step: 'final', frontLayout: 'left-v1' })
      expect(marks).toEqual([[1520, 'right'], [105, 'left']])
      expect(ctx.fillText.mock.calls[0]).toEqual([config.identity.name, 1510, 900])
      expect(ctx.fillText.mock.calls[2]).toEqual([config.identity.name, 105, 900, 1390])
    } finally { dom.window.close() }
  })

  it('shows a recoverable error when the server cannot return the owned design', async () => {
    const { dom } = await scene('preview', false)
    try {
      expect(dom.window.document.querySelector('[role="alert"]')?.textContent).toContain('could not be loaded')
      expect(dom.window.document.querySelector('#iqCard')).toBeNull()
    } finally { dom.window.close() }
  })
  it('preserves an explicitly unengraved card when resuming', async () => {
    const { dom, current } = await scene('resume', true, { ...config, identity: { ...config.identity, name: '' } })
    try {
      expect(current.identity.name).toBe('')
      expect(dom.window.document.querySelector('#frontName')!.textContent).toBe('')
    } finally { dom.window.close() }
  })

  it('returns to the submitted card rather than a different newer manual save', async () => {
    const history = [
      { id: 'IQD-OTHER', saveMode: 'manual', configuration: { ...config, material: 'Walnut', identity: { ...config.identity, name: 'Other Design' } } },
      { id: 'IQD-SENT', saveMode: 'auto', configuration: config },
    ]
    const { dom, current } = await scene('restore', true, config, history, '{"designId":"IQD-SENT"}')
    try {
      expect(current).toMatchObject(config)
      expect(dom.window.document.querySelector('#frontName')!.textContent).toBe('Rohan Biligi')
      expect(dom.window.document.querySelector('#iq-atelier')!.classList.contains('order-review-mode')).toBe(true)
    } finally { dom.window.close() }
  })

  it.each([null, '{}', '{"designId":null}', 'not-json'])('does not guess the submitted card from an absent or corrupt reference (%j)', async marker => {
    const { dom } = await scene('restore', true, config, [{ id: 'IQD-OTHER', saveMode: 'manual', configuration: config }], marker)
    try {
      expect(dom.window.document.querySelector('[role="alert"]')?.textContent).toContain('browser')
      expect(dom.window.document.querySelector('#iqCard')).toBeNull()
    } finally { dom.window.close() }
  })

  it.each([undefined, null])('does not turn a missing configuration into a default saved card (%j)', async configuration => {
    const { dom } = await scene('restore', true, config, [{ id: 'IQD-SENT', configuration }], '{"designId":"IQD-SENT"}')
    try {
      expect(dom.window.document.querySelector('[role="alert"]')?.textContent).toContain('browser')
      expect(dom.window.document.querySelector('#iqCard')).toBeNull()
    } finally { dom.window.close() }
  })

  it.each([{ history: [] }, { history: [{ id: 'IQD-OTHER', configuration: config }] }])('does not substitute a default or another card when the submitted card is unavailable ($history)', async ({ history }) => {
    const { dom } = await scene('restore', true, config, history, '{"designId":"IQD-MISSING"}')
    try {
      expect(dom.window.document.querySelector('[role="alert"]')?.textContent).toContain('browser')
      expect(dom.window.document.querySelector('#iqCard')).toBeNull()
      expect(JSON.parse(dom.window.localStorage.getItem('iqcard.savedDesigns.v1')!)).toEqual(history)
    } finally { dom.window.close() }
  })

  it('checkpoints the exact submitted configuration before leaving for email', async () => {
    const { dom, confirmBuild, restoreSavedDesign } = await scene('normal')
    try {
      restoreSavedDesign({ id: 'IQD-SUBMITTED', configuration: { ...config, step: 'final' } })
      dom.window.document.querySelector<HTMLInputElement>('#handoffEmail')!.value = 'fixture@example.test'
      let requested = false
      dom.window.fetch = async () => {
        const records = JSON.parse(dom.window.localStorage.getItem('iqcard.savedDesigns.v1')!)
        expect(records[0]).toMatchObject({ id: 'IQD-SUBMITTED', saveMode: 'manual', configuration: { ...config, identity: { ...config.identity, fineTune: { ...config.identity.fineTune, align: 'left', x: 0 } }, logo: { ...config.logo, align: 'left', x: 0, y: 0, scale: 1 } } })
        expect(JSON.parse(dom.window.localStorage.getItem('iqcard.checkoutHandoff.v1')!)).toEqual({ designId: 'IQD-SUBMITTED' })
        requested = true
        return { ok: true, json: async () => ({ ok: true, sent: true }) } as Response
      }
      expect(await confirmBuild()).toMatchObject({
        designId: 'IQD-SUBMITTED',
        configuration: { frontLayout: 'left-v1', identity: { fineTune: { align: 'left', x: 0 } }, logo: { align: 'left', x: 0 } },
        manufacturing: { identity: { fineTune: { align: 'left', x: 0 }, logoPlacement: { align: 'left', x: 0 } } },
      })
      expect(requested).toBe(true)
    } finally { dom.window.close() }
  })

  it.each(['iqcard.savedDesigns.v1', 'iqcard.checkoutHandoff.v1'])('does not send an email request when recovery storage fails (%s)', async key => {
    const { dom, confirmBuild, restoreSavedDesign } = await scene('normal')
    let requested = false
    const original = dom.window.Storage.prototype.setItem
    const storage = vi.spyOn(dom.window.Storage.prototype, 'setItem').mockImplementation(function (this: Storage, storedKey: string, value: string) {
      if (storedKey === key) throw new Error('QuotaExceededError')
      original.call(this, storedKey, value)
    })
    try {
      restoreSavedDesign({ id: 'IQD-SUBMITTED', configuration: { ...config, step: 'final' } })
      dom.window.document.querySelector<HTMLInputElement>('#handoffEmail')!.value = 'fixture@example.test'
      dom.window.fetch = async () => { requested = true; return { ok: true, json: async () => ({ ok: true }) } as Response }
      expect(await confirmBuild()).toBeNull()
      expect(requested).toBe(false)
      expect(dom.window.document.querySelector('#handoffMessage')!.textContent).not.toBe('')
    } finally { storage.mockRestore(); dom.window.close() }
  })

})

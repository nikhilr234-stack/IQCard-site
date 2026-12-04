'use client'

import { useState } from 'react'
import Image from 'next/image'
import { HOME_MATERIALS } from '@/lib/landing/homepage-content'
import styles from './landing-page.module.css'

type Material = (typeof HOME_MATERIALS)[number]
type FinishRequest = { material: Material }
type FinishState = {
  current: Material
  previous?: Material
  pending?: FinishRequest
  failed?: Material
}

export function LandingMaterials() {
  const [finish, setFinish] = useState<FinishState>({ current: HOME_MATERIALS[6] })
  const [name, setName] = useState('')
  const engraving = name.trim() || 'Your name'
  const selected = finish.pending?.material ?? finish.current
  const surfaces: { material: Material; status: string; request?: FinishRequest }[] = [
    { material: finish.current, status: 'current' },
    ...(finish.previous ? [{ material: finish.previous, status: 'previous' }] : []),
    ...(finish.pending ? [{ material: finish.pending.material, status: 'pending', request: finish.pending }] : []),
  ]

  function choose(material: Material) {
    setFinish(state => {
      if (state.pending?.material === material) return state
      if (state.current === material) return { ...state, pending: undefined, failed: undefined }
      if (state.previous === material) return { current: material, previous: state.current }
      return { ...state, pending: { material }, failed: undefined }
    })
  }

  function finishRequest(request: FinishRequest, loaded: boolean) {
    setFinish(state => {
      if (state.pending !== request) return state
      return loaded
        ? { current: request.material, previous: state.current }
        : { ...state, pending: undefined, failed: request.material }
    })
  }

  return <div className={styles.materialExplorer}>
    <div className={styles.materialPreview}>
      <div className={`${styles.sampleCard} ${finish.current.light ? styles.sampleCardLight : ''}`} data-finish={finish.current.key}>
        {surfaces.map(({ material, status, request }) =>
          <Image key={material.key} src={`/customize/surfaces/v2/${material.key}.webp`} alt="" width={1000} height={630} sizes="(max-width: 760px) 85vw, 40vw"
            data-surface={status} data-fade={status === 'current' && finish.previous ? 'true' : undefined}
            onLoad={request ? () => finishRequest(request, true) : undefined}
            onError={request ? () => finishRequest(request, false) : undefined} />
        )}
        <span className={styles.cardMark}>iq</span>
        <strong className={styles.engraving} data-long={engraving.length > 17 ? 'true' : undefined}>{engraving}</strong>
      </div>
      <label className={styles.nameField} htmlFor="card-preview-name">
        <span>Try your name on it</span>
        <input id="card-preview-name" value={name} onChange={event => setName(event.target.value)} maxLength={28} autoComplete="off" spellCheck={false} placeholder="Your name" />
      </label>
      <p aria-live="polite" aria-atomic="true"><strong>{finish.current.name}</strong><span>{finish.failed ? `Couldn’t load ${finish.failed.name}. Tap its finish to try again.` : finish.current.description}</span></p>
    </div>
    <fieldset className={styles.materialChoices}><legend>Explore the finishes</legend><div>{HOME_MATERIALS.map(material => <button type="button" key={material.key} aria-pressed={selected.key === material.key} aria-label={`${material.name} finish`} onClick={() => choose(material)} title={material.name}><Image src={`/customize/surfaces/v2/thumbs/${material.key}.webp`} alt="" width={42} height={42} sizes="42px" /><span>{material.name}</span></button>)}</div></fieldset>
    <p className={styles.previewNote}>Finish preview. Personalise and save your card in the designer.</p>
  </div>
}

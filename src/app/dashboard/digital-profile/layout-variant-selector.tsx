'use client'

import styles from './layout-variant-selector.module.css'
import { PROFILE_TEMPLATE_OPTIONS } from '@/lib/profile/presentation'
import { getTemplateVariants } from '@/lib/profile/template-variants'
import type { ProfileTemplate } from '@/lib/profile/types'

type LayoutVariantSelectorProps = {
  template: ProfileTemplate
  value: string
  onChange: (variant: string) => void
}

export function LayoutVariantSelector({ template, value, onChange }: LayoutVariantSelectorProps) {
  const templateName = PROFILE_TEMPLATE_OPTIONS.find((option) => option.id === template)?.name ?? template

  return <div className={styles.section}>
    <h3 id="digital-profile-layout-title">{templateName} layouts</h3>
    <div className={styles.grid} role="group" aria-label={`${templateName} layout variants`}>
      {getTemplateVariants(template).map((variant) => <button
        key={variant.id}
        type="button"
        aria-label={`${templateName} layout: ${variant.label}. ${variant.description}`}
        aria-pressed={value === variant.id}
        onClick={() => onChange(variant.id)}
      >{variant.label}</button>)}
    </div>
    <p>{getTemplateVariants(template).find(({ id }) => id === value)?.description}</p>
  </div>
}

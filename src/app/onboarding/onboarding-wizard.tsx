'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useActionState, useEffect, useState } from 'react'
import {
  completeOnboarding,
  checkAddressOptions,
  saveAddressStep,
  saveContactStep,
  saveContentStep,
  saveIdentityStep,
  savePreviewStep,
} from '@/app/actions/onboarding'
import type { OnboardingActionState } from '@/lib/onboarding/action-runner'
import { onboardingPath, onboardingSteps } from '@/lib/onboarding/steps'
import type { OnboardingStep } from '@/lib/onboarding/types'
import { PublicProfile } from '@/components/public-profile'
import type { CoverPresentation, Profile } from '@/lib/profile/types'
import { onboardingStepLabels } from './onboarding-styles'
import { publicProfileUrl } from '@/lib/site-routing'

const initialState: OnboardingActionState = { ok: false, fieldErrors: {} }
type StepAction = (state: OnboardingActionState, formData: FormData) => Promise<OnboardingActionState>

const actions: Record<OnboardingStep, StepAction> = {
  identity: saveIdentityStep,
  contact: saveContactStep,
  content: saveContentStep,
  address: saveAddressStep,
  preview: savePreviewStep,
  publish: completeOnboarding,
}

const stepCopy: Record<OnboardingStep, { eyebrow: string; title: string; lead: string }> = {
  identity: { eyebrow: '01 · IDENTITY', title: 'Start with you.', lead: 'Add your name and the details you want people to see on your profile.' },
  contact: { eyebrow: '02 · CONTACT', title: 'Choose how people reach you.', lead: 'Everything here is optional and private unless you explicitly make it visible.' },
  content: { eyebrow: '03 · CONTENT', title: 'Give people somewhere useful to go.', lead: 'Add complete links now, or leave this step empty and return later.' },
  address: { eyebrow: '04 · ADDRESS', title: 'Choose your public address.', lead: 'This is the short IQ Card URL you can share everywhere.' },
  preview: { eyebrow: '05 · PREVIEW', title: 'Your profile, coming to life.', lead: 'Take a look at your profile before sending it for review.' },
  publish: { eyebrow: '06 · REVIEW', title: 'One last look.', lead: 'You are almost ready to share your world.' },
}

function ErrorText({ id, message }: { id: string; message?: string }) {
  return message ? <p id={id} className="onboarding-field-error" aria-live="polite">{message}</p> : null
}

function splitName(name: string) {
  if (name.trim().toUpperCase() === 'YOUR NAME' || name.trim().toUpperCase() === 'GUEST USER') return { firstName: '', lastName: '' }
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return { firstName: parts[0] ?? '', lastName: parts.slice(1).join(' ') }
}

export function OnboardingWizard({ step, profile, verifiedEmail, designId, siteUrl, presentation }: { presentation: CoverPresentation; step: OnboardingStep; profile: Profile; verifiedEmail: string; designId: string | null; siteUrl: string }) {
  const router = useRouter()
  const displayUrl = publicProfileUrl(siteUrl, profile.slug).replace(/^https?:\/\//, '')
  const addressPrefix = `${new URL(siteUrl).host}/`
  const [state, formAction, pending] = useActionState(actions[step], initialState)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  useEffect(() => () => { if (photoPreview) URL.revokeObjectURL(photoPreview) }, [photoPreview])
  const [address, setAddress] = useState(profile.slug)
  const [addressCheckResult, setAddressCheckResult] = useState<{ address: string; result: { normalized: string; available: boolean | null; suggestions: string[] } } | null>(null)
  const [addressErrorFor, setAddressErrorFor] = useState<string | null>(null)
  const addressCheck = addressCheckResult?.address === address ? addressCheckResult.result : null
  const addressError = addressErrorFor === address
  useEffect(() => {
    if (step !== 'address') return
    let active = true
    const timer = setTimeout(() => {
      checkAddressOptions(address).then((result) => { if (active) setAddressCheckResult({ address, result }) }).catch(() => { if (active) setAddressErrorFor(address) })
    }, 350)
    return () => { active = false; clearTimeout(timer) }
  }, [address, step])
  const [links, setLinks] = useState(profile.profile_links.map(({ label, url }) => ({ label, url })))
  const { firstName, lastName } = splitName(profile.full_name)
  const index = onboardingSteps.indexOf(step)
  const previous = onboardingSteps[index - 1]
  const copy = stepCopy[step]

  useEffect(() => {
    if (state.ok && state.next) {
      router.push(state.next)
      return
    }
    const invalid = document.querySelector('[aria-invalid="true"]')
    if (invalid instanceof HTMLElement) invalid.focus()
  }, [router, state])

  const addLink = () => setLinks((current) => current.length >= 12 ? current : [...current, { label: '', url: '' }])
  const updateLink = (linkIndex: number, key: 'label' | 'url', value: string) => setLinks((current) => current.map((link, currentIndex) => currentIndex === linkIndex ? { ...link, [key]: value } : link))
  const removeLink = (linkIndex: number) => setLinks((current) => current.filter((_, currentIndex) => currentIndex !== linkIndex))

  return <section className="onboarding-stage" data-step={step} aria-labelledby="onboarding-title">
    <div className="onboarding-copy">
      <p>{copy.eyebrow}</p><h1 id="onboarding-title">{copy.title}</h1><span>{copy.lead}</span>
      <div className="onboarding-card-note"><i /><div><strong>Your card is connected</strong><small>Your saved design stays with you as you create your profile.</small></div></div>
    </div>

    <form action={formAction} className="onboarding-form" noValidate>
      {step === 'identity' && <>
        <div className="onboarding-grid">
          <div className="onboarding-photo-field wide">
            <label htmlFor="onboarding-photo"><span>Profile photo <small>Optional</small></span></label>
            {(photoPreview || profile.photo_url) ? <Image src={photoPreview || profile.photo_url!} alt="Your profile photo" width={80} height={80} unoptimized className="onboarding-photo-preview" /> : null}
            <input id="onboarding-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" aria-invalid={Boolean(state.fieldErrors.photo)} aria-describedby="photo-help photo-error" onChange={event => {
              const file = event.target.files?.[0]
              setPhotoPreview(file && ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ? URL.createObjectURL(file) : null)
            }} />
            <small id="photo-help">JPEG, PNG or WebP · up to 5 MB. Choose a portrait, or add one later.</small>
            <ErrorText id="photo-error" message={state.fieldErrors.photo} />
          </div>
          <label htmlFor="onboarding-first-name"><span>First name <em>Required</em></span><input id="onboarding-first-name" name="firstName" autoComplete="given-name" defaultValue={firstName} required aria-invalid={Boolean(state.fieldErrors.firstName)} aria-describedby="firstName-error" /><ErrorText id="firstName-error" message={state.fieldErrors.firstName} /></label>
          <label htmlFor="onboarding-last-name"><span>Last name <em>Required</em></span><input id="onboarding-last-name" name="lastName" autoComplete="family-name" defaultValue={lastName} required aria-invalid={Boolean(state.fieldErrors.lastName)} aria-describedby="lastName-error" /><ErrorText id="lastName-error" message={state.fieldErrors.lastName} /></label>
          <label className="wide" htmlFor="onboarding-headline"><span>Role or title <small>Optional</small></span><input id="onboarding-headline" name="headline" defaultValue={profile.headline} aria-invalid={Boolean(state.fieldErrors.headline)} aria-describedby="headline-error" /><ErrorText id="headline-error" message={state.fieldErrors.headline} /></label>
          <label className="wide" htmlFor="onboarding-bio"><span>Short biography <small>Optional</small></span><textarea id="onboarding-bio" name="bio" defaultValue={profile.bio} rows={5} aria-invalid={Boolean(state.fieldErrors.bio)} aria-describedby="bio-error" /><ErrorText id="bio-error" message={state.fieldErrors.bio} /></label>
        </div>
      </>}

      {step === 'contact' && <div className="onboarding-grid">
        <div className="onboarding-verified wide"><span>Verified account email</span><strong>{verifiedEmail}</strong><small>Used securely for sign-in. It is never made public automatically.</small></div>
        {[
          ['publicEmail', 'Public email', profile.email, profile.public_email_visible],
          ['phone', 'Phone', profile.phone, profile.phone_visible],
          ['whatsapp', 'WhatsApp', profile.whatsapp ?? '', profile.whatsapp_visible],
          ['location', 'Location', profile.location ?? '', profile.location_visible],
        ].map(([name, label, value, visible]) => {
          const fieldName = String(name)
          const inputId = `onboarding-${fieldName}`
          const visibilityId = `${inputId}-visible`
          return <div className="onboarding-contact-field" key={fieldName}>
            <label htmlFor={inputId}><span>{String(label)} <small>Optional</small></span></label>
            <input id={inputId} type={fieldName === 'publicEmail' ? 'email' : fieldName === 'location' ? 'text' : 'tel'} autoComplete={fieldName === 'publicEmail' ? 'email' : fieldName === 'location' ? 'address-level2' : 'tel'} name={fieldName} defaultValue={String(value ?? '')} aria-invalid={Boolean(state.fieldErrors[fieldName])} aria-describedby={`${fieldName}-error`} />
            <ErrorText id={`${fieldName}-error`} message={state.fieldErrors[fieldName]} />
            <label className="onboarding-visibility" htmlFor={visibilityId}>
              <input id={visibilityId} type="checkbox" name={`${fieldName}Visible`} defaultChecked={Boolean(visible)} />
              Show on public profile
            </label>
          </div>
        })}
      </div>}

      {step === 'content' && <div className="onboarding-links">
        <input id="onboarding-links" type="hidden" name="links" value={JSON.stringify(links)} readOnly />
        {links.map((link, linkIndex) => <div className="onboarding-link-row" key={linkIndex}>
          <label htmlFor={`onboarding-link-${linkIndex}-label`}><span>Label</span><input id={`onboarding-link-${linkIndex}-label`} value={link.label} onChange={(event) => updateLink(linkIndex, 'label', event.target.value)} aria-invalid={Boolean(state.fieldErrors[`links.${linkIndex}.label`])} aria-describedby={`link-${linkIndex}-label-error`} /><ErrorText id={`link-${linkIndex}-label-error`} message={state.fieldErrors[`links.${linkIndex}.label`]} /></label>
          <label htmlFor={`onboarding-link-${linkIndex}-url`}><span>Website or contact link</span><input id={`onboarding-link-${linkIndex}-url`} value={link.url} placeholder="example.com" inputMode="url" autoCapitalize="none" autoCorrect="off" onChange={(event) => updateLink(linkIndex, 'url', event.target.value)} aria-invalid={Boolean(state.fieldErrors[`links.${linkIndex}.url`])} aria-describedby={`link-${linkIndex}-url-error`} /><ErrorText id={`link-${linkIndex}-url-error`} message={state.fieldErrors[`links.${linkIndex}.url`]} /></label>
          <button type="button" onClick={() => removeLink(linkIndex)} aria-label={`Remove link ${linkIndex + 1}`}>Remove</button>
        </div>)}
        <ErrorText id="links-error" message={state.fieldErrors.links} />
        <p aria-live="polite">{links.length}/12 links{links.length >= 12 ? ' · Link limit reached. Remove one to add another.' : ''}</p><button type="button" className="onboarding-add" disabled={links.length >= 12} onClick={addLink}>＋ Add link</button>
      </div>}

      {step === 'address' && <div className="onboarding-address">
        <label htmlFor="onboarding-slug"><span>Public profile URL <em>Required</em></span><div><b>{addressPrefix}</b><input id="onboarding-slug" name="slug" value={address} onChange={(event) => setAddress(event.target.value)} required autoCapitalize="none" aria-invalid={Boolean(state.fieldErrors.slug) || addressCheck?.available === false} aria-describedby="slug-help slug-status slug-error" /></div></label>
        <p id="slug-help">Start with your first name. Keep it short and easy to share.</p>
        <p id="slug-status" role="status">{addressError ? 'Availability could not be checked. You can still try saving.' : !addressCheck ? 'Checking availability…' : addressCheck.available === false ? 'This address is already taken.' : addressCheck.available === true ? `${addressCheck.normalized} is available.` : 'Enter an address to check availability.'}</p>
        <ErrorText id="slug-error" message={state.fieldErrors.slug} />
        {addressCheck?.suggestions.length ? <div className="onboarding-suggestions"><span>Available ideas</span><div>{addressCheck.suggestions.map((slug) => <button type="button" key={slug} onClick={() => setAddress(slug)}>{addressPrefix}{slug}</button>)}</div><small>Availability is confirmed when you save.</small></div> : null}
      </div>}

      {step === 'preview' && <div className="onboarding-preview-panel">
        <div className="onboarding-panel-head"><div><strong>Your profile</strong><p>Private preview · this is your actual profile layout</p></div><span>Preview</span></div>
        <div className="onboarding-device-stage"><div className="onboarding-device"><div className="onboarding-device-screen digital-profile-phone-screen"><PublicProfile profile={profile} presentation={presentation} preview /></div></div></div>
        <div className="onboarding-preview-caption"><span>Your profile address</span><strong>{displayUrl}</strong><p>Scroll inside the preview to explore your profile. This draft remains private until IQ Card approves it.</p></div>
      </div>}

      {step === 'publish' && <div className="onboarding-review">
        <div className="onboarding-review-heading"><span>READY FOR REVIEW</span><h2>Everything in one place.</h2><p>We’ll review your profile before it goes live. You can continue to make it yours later.</p></div>
        <dl><div><dt>Name</dt><dd>{profile.full_name}</dd></div><div><dt>Profile address</dt><dd>{displayUrl}</dd></div><div><dt>Visibility</dt><dd>Private until approved</dd></div></dl>
        <div className="onboarding-review-note"><strong>What happens next?</strong><p>Submit your profile to the IQ Card admin queue. Only IQ Card can publish it after review.</p></div>
        <ErrorText id="publish-name-error" message={state.fieldErrors.fullName} /><ErrorText id="publish-email-error" message={state.fieldErrors.verifiedEmail} /><ErrorText id="publish-slug-error" message={state.fieldErrors.slug} />
      </div>}

      {state.formError && <p className="onboarding-form-error" role="alert" aria-live="polite">{state.formError}</p>}
      <footer className="onboarding-actions">
        {previous ? <Link href={onboardingPath(previous)}>← Back</Link> : <Link href="/customize">← Back to card</Link>}
        <div>
          {step === 'publish' ? <button type="submit" disabled={pending}>{pending ? 'Sending for review…' : 'Submit for review'}</button> : <button type="submit" disabled={pending || (step === 'address' && addressCheck?.available === false)}>{pending ? 'Saving…' : step === 'preview' ? 'Looks good — Continue' : 'Save & Continue'}</button>}
        </div>
      </footer>
    </form>
  </section>
}

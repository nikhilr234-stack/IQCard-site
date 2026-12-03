import Image from 'next/image'
import Link from 'next/link'
import type { CSSProperties } from 'react'

import { buildPublicProfileView, needsCompactProfileName } from '@/lib/profile/public-profile'
import { ProfileLinkList } from '@/components/profile-link-list'
import { ProfileWhatsNext } from '@/components/profile-whats-next'
import { getProfileDesignDataAttributes, getProfileDesignStyle } from '@/lib/profile/design'
import { profileCoverImageUrl } from '@/lib/profile/media-urls'
import type { NormalizedCoverPresentation, Profile } from '@/lib/profile/types'

type CoverProfileProps = {
  profile: Profile
  presentation: NormalizedCoverPresentation
  preview?: boolean
}

type CoverStyle = CSSProperties & {
  '--cover-focal-y'?: string
  '--cover-overlay'?: number
}

function profilePhotoUrl(profile: Profile, photoPathOverride: string | null) {
  if (!photoPathOverride || photoPathOverride === profile.photo_path) return profile.photo_url ?? null
  if (photoPathOverride.startsWith('/api/gift-media?')) return photoPathOverride
  return `/api/profile-photo?path=${encodeURIComponent(photoPathOverride)}`
}

export function CoverProfile({ profile, presentation, preview = false }: CoverProfileProps) {
  const view = buildPublicProfileView(profile)
  const displayName = profile.full_name || 'Your name'
  const { cover } = presentation
  const coverUrl = cover.backgroundEnabled
    ? profileCoverImageUrl(cover.coverPath, preview ? 'private' : 'published')
    : null
  const photoUrl = profilePhotoUrl(profile, cover.photoPathOverride)
  const style: CoverStyle = {
    ...getProfileDesignStyle(presentation.design),
    '--cover-overlay': cover.overlay,
    '--cover-focal-y': `${cover.focalY}%`,
  }

  return <main className={`cover-profile-shell cover-profile--${cover.alignment} profile-design-root`} data-template="cover" data-long-profile-name={needsCompactProfileName(profile.full_name) || undefined} data-cover-background={String(Boolean(coverUrl))} data-layout-variant={presentation.templateSettings.cover.variant} style={style} {...getProfileDesignDataAttributes(presentation.design)}>
    <div className={`cover-profile-wallpaper${coverUrl ? '' : ' is-fallback'}`} aria-hidden="true" data-profile-cover-background={coverUrl ? '' : undefined}>
      {coverUrl ? <Image
        src={coverUrl}
        alt=""
        fill
        sizes="100vw"
        preload={!preview}
        unoptimized={preview}
        style={{ objectFit: 'cover', objectPosition: `center ${cover.focalY}%` }}
      /> : null}
    </div>
    <div className="cover-profile-overlay" aria-hidden="true" />

    <div className="cover-profile-page">
      {preview ? <div className="cover-preview-badge">Private preview</div> : null}
      <header className="cover-profile-topbar">
        <Link className="cover-profile-brand" data-iq-brand="primary" href="/" aria-label="IQ Card home">iq</Link>
      </header>

      <section className="cover-profile-lower-third" aria-labelledby="cover-profile-name">
        <div className={`cover-profile-identity${photoUrl ? ' has-photo' : ''}`} data-profile-identity>
          <div className="cover-profile-photo" role={photoUrl ? undefined : 'img'} aria-label={photoUrl ? undefined : `${displayName} initials`}>
            {photoUrl ? <Image unoptimized={photoUrl.startsWith('/api/admin/profile-media?')} src={photoUrl} alt={`${displayName} profile photo`} fill sizes="96px" loading="eager" fetchPriority="high" /> : <span>{view.initials}</span>}
          </div>
          <div className="cover-profile-nameplate">
            <h1 id="cover-profile-name">{displayName}</h1>
            {profile.headline ? <p className="cover-profile-role">{profile.headline}</p> : null}
            {profile.tagline ? <p className="cover-profile-tagline">{profile.tagline}</p> : null}
            {view.location ? <p className="cover-profile-location">{view.location}</p> : null}
          </div>
        </div>

        <div className="cover-profile-content">
          {profile.bio ? <p className="cover-profile-bio">{profile.bio}</p> : null}
          <div className="cover-profile-actions">
            {preview ? <span className="cover-profile-save is-disabled">Save Contact<span aria-hidden="true">↓</span></span> : <a className="cover-profile-save" href={view.saveContactHref}>Save Contact<span aria-hidden="true">↓</span></a>}
          </div>

          <ProfileLinkList links={view.links} design={presentation.design} className="cover-profile-links" linkClassName="cover-profile-link" />

          {view.callHref || view.emailHref || view.whatsappHref ? <nav className="cover-profile-contact-actions" aria-label={`Contact ${displayName}`}>
            {view.callHref ? <a href={view.callHref}>Call</a> : null}
            {view.emailHref ? <a href={view.emailHref}>Email</a> : null}
            {view.whatsappHref ? <a href={view.whatsappHref} target="_blank" rel="noopener noreferrer">WhatsApp</a> : null}
          </nav> : null}
          <ProfileWhatsNext items={presentation.whatsNext} />
        </div>
      </section>

      <footer className="cover-profile-footer">{presentation.design.footer.showMadeWithIq ? <span>Made with <strong>iq</strong></span> : null}<span className="cover-profile-credit">Designed by Nikki · Directed by Ashwin</span><span className="cover-profile-footer-actions"><Link href="/customize">Design yours →</Link></span></footer>
    </div>
  </main>
}

import Image from 'next/image'
import { FiArrowDown, FiPlus } from 'react-icons/fi'
import styles from './landing-page.module.css'

const photos = [
  { src: 'finish-lineup', title: 'The finish lineup', alt: 'Six physical IQ Cards fanned out, with a stone-look card in front', width: 1088, height: 612 },
  { src: 'travertine-card', title: 'Travertine', alt: 'A single travertine-look IQ Card personalised with Nikhil’s name', width: 1088, height: 612 },
  { src: 'wood-grain-card', title: 'Wood grain', alt: 'A dark wood-grain IQ Card personalised with Vishnu’s name', width: 1088, height: 612 },
  { src: 'grey-finish-detail', title: 'A closer look', alt: 'Close-up of the lettering and rounded edge of Rishi’s grey card', width: 1088, height: 612 },
  { src: 'card-and-watch', title: 'Everyday carry', alt: 'Nikhil’s stone-look IQ Card resting beside a stainless-steel watch', width: 1088, height: 816 },
  { src: 'cards-and-sunglasses', title: 'Finishes side by side', alt: 'Several IQ Card finishes laid out below a pair of sunglasses', width: 1088, height: 612 },
  { src: 'finish-detail', title: 'Texture up close', alt: 'Close-up of four IQ Cards showing stone, wood grain and grey textures', width: 1088, height: 612 },
  { src: 'wood-grain-angle', title: 'Another angle', alt: 'Vishnu’s wood-grain IQ Card seen at a different angle', width: 1088, height: 612 },
] as const

function PhotoGrid({ items }: { items: readonly (typeof photos)[number][] }) {
  return <div className={styles.realCardGrid}>
    {items.map(photo => <figure className={styles.realCardTile} key={photo.src}>
      <div className={styles.realCardFrame}>
        <Image src={`/homepage/real-cards/${photo.src}.webp`} alt={photo.alt}
          width={photo.width} height={photo.height} sizes="(max-width: 760px) 43vw, (max-width: 1330px) 23vw, 304px" />
      </div>
      <figcaption>{photo.title}</figcaption>
    </figure>)}
  </div>
}

export function RealCardGallery() {
  return <section id="real-cards" className={`${styles.container} ${styles.realCardGallery}`} aria-labelledby="real-cards-heading">
    <div className={styles.realCardHeading}>
      <div><p className={styles.realCardLabel}>The physical IQ Card</p><h2 id="real-cards-heading">Real cards. Real finishes.</h2></div>
      <a className={styles.textLink} href="#iq-customize-tease">Try a finish <FiArrowDown aria-hidden="true" /></a>
    </div>
    <PhotoGrid items={photos.slice(0, 4)} />
    <details className={styles.realCardMore}>
      <summary><span className={styles.showCardPhotos}>View 4 more photos</span><span className={styles.hideCardPhotos}>Show fewer photos</span><FiPlus aria-hidden="true" /></summary>
      <PhotoGrid items={photos.slice(4)} />
    </details>
  </section>
}

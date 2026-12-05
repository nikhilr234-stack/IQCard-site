import Image from 'next/image'
import styles from './landing-page.module.css'

export function FinishPhotography() {
  return <figure className={styles.finishPhotography}>
    <div className={styles.finishPhotoComposition}>
      <Image src="/homepage/real-cards/finish-lineup.webp" alt="Six physical IQ Cards fanned out, with Nikhil’s travertine-look card in front"
        width={1088} height={612} sizes="(max-width: 760px) 90vw, 440px" className={styles.finishPhotoMain} />
      <div className={styles.finishPhotoInset}>
        <Image src="/homepage/real-cards/grey-finish-detail.webp" alt="Detail of the lettering, texture and rounded edge of a grey IQ Card"
          width={1088} height={612} sizes="(max-width: 420px) 27vw, 144px" />
      </div>
    </div>
    <figcaption><span>Photographed IQ Cards</span><span>Finish &amp; detail</span></figcaption>
  </figure>
}

import type { AdminEngagement } from '@/lib/analytics/admin-engagement'
import styles from './card-engagement.module.css'

const devices = ['iPhone','Android','Other','Unknown'] as const
const number = new Intl.NumberFormat('en-IN')
const date = new Intl.DateTimeFormat('en-IN', { day:'numeric',month:'short',timeZone:'UTC' })
const label = (day: string) => date.format(new Date(day + 'T00:00:00Z'))

function DailyChart({ title, points, field }: { title: string; points: AdminEngagement['daily']; field: 'views' | 'taps' }) {
  const maximum = Math.max(1, ...points.map(point => point[field]))
  const total = points.reduce((sum, point) => sum + point[field], 0)
  return <section className={styles.panel}>
    <h3>{title}</h3>
    <p className={styles.total}>{number.format(total)}</p>
    <div className={styles.chart} aria-hidden="true">
      {points.map(point => <div className={styles.column} key={point.day} title={label(point.day) + ': ' + point[field]}>
        <span style={{ height: (point[field] / maximum * 100) + '%' }} data-zero={point[field] === 0} data-kind={field} />
      </div>)}
    </div>
    {points.length > 1 ? <div className={styles.axis} aria-hidden="true"><span>{label(points[0].day)}</span><span>{label(points[points.length - 1].day)}</span></div> : null}
    <details className={styles.details}><summary>Daily counts</summary><table>
      <thead><tr><th scope="col">Day (IST)</th><th scope="col">Count</th></tr></thead>
      <tbody>{[...points].reverse().map(point => <tr key={point.day}><th scope="row">{label(point.day)}</th><td>{number.format(point[field])}</td></tr>)}</tbody>
    </table></details>
  </section>
}

function Ranking({ title, entries, empty }: { title: string; entries: AdminEngagement['cards']; empty: string }) {
  return <section className={styles.panel}><h3>{title}</h3>
    {entries.length ? <ol className={styles.ranking}>
      {entries.map((item) => <li key={item.id}>
        <div className={styles.rankDetail}><span>{item.name}{item.label ? <small>{item.label}</small> : null}</span><strong>{number.format(item.count)}</strong></div>
        <span className={styles.track} aria-hidden="true"><span style={{ width: item.count / entries[0].count * 100 + '%' }} /></span>
      </li>)}
    </ol> : <p className={styles.note}>{empty}</p>}
  </section>
}

export function CardEngagement({ data }: { data: AdminEngagement | null }) {
  return <section className={styles.engagement} aria-label="Card and profile engagement">
    <div><h2>Card &amp; profile engagement</h2><p className={styles.note}>Last 30 days · India time</p></div>
    {data ? <>
      <div className={styles.grid}>
        {data.viewsAvailable ? <DailyChart title="Daily profile views" points={data.daily} field="views" /> : <section className={styles.panel}><h3>Daily profile views</h3><p className={styles.note}>Historical views are not available in this environment.</p></section>}
        <DailyChart title="Daily card taps" points={data.daily} field="taps" />
        <Ranking title="Most-tapped cards" entries={data.cards} empty="No tracked card opens yet. Use a tracked NFC link when programming a new card." />
        <section className={styles.panel}><h3>Devices opening tracked cards</h3>
          <dl className={styles.devices}>{devices.map(device => <div key={device}><dt>{device}</dt><dd>{number.format(data.devices[device] ?? 0)}</dd></div>)}</dl>
          <p className={styles.note}>Device categories only. Repeat opens are counted; visitor names aren’t collected.</p>
        </section>
        {data.viewsAvailable ? <Ranking title="Most-viewed profiles" entries={data.profiles} empty="No recorded profile views in this date range." /> : null}
      </div>
      <p className={styles.note}>Card taps count opens of new tracked NFC links, including manually opened copies. Older card links still work and their visits appear under profile views.</p>
    </> : <p className={styles.note}>Engagement data couldn’t be loaded. The rest of Analytics is still available.</p>}
  </section>
}

import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { CardEngagement } from './CardEngagement'

it('keeps historical profile views apart from new-card taps and shows device types', () => {
  const html = renderToStaticMarkup(<CardEngagement data={{viewsAvailable:true,daily:[{day:'2026-12-10',views:12,taps:2}],cards:[{id:'c',name:'Example Owner',label:'IQ-123',count:2}],profiles:[],devices:{iPhone:2}}}/>)
  for (const visible of ['Daily profile views', 'Daily card taps', 'Example Owner', 'iPhone', 'Daily counts']) expect(html).toContain(visible)
})

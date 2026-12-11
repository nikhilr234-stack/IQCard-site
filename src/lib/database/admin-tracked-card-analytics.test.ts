import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { expect, it } from 'vitest'

it('issues stable links, separates historical views, and reports daily tracked opens without visitor identities', async () => {
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create table public.profiles(id uuid primary key, owner_id uuid, slug text, full_name text, status text);
      create table public.paid_orders(id uuid primary key, order_number text, owner_id uuid, profile_id uuid, payment_status text, fulfillment_status text);
      create table public.profile_analytics_events(profile_id uuid,event_type text,occurred_at timestamptz);
      insert into public.profiles values
        ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001','owner','Demo Owner','published'),
        ('10000000-0000-0000-0000-000000000002', null,'gift','Demo Gift','published');
      insert into public.paid_orders values
        ('30000000-0000-0000-0000-000000000001', 'IQ-TEST-1','20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','paid','in_production'),
        ('30000000-0000-0000-0000-000000000002', 'IQ-TEST-2','20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','pending','unfulfilled');
      insert into public.profile_analytics_events values
        ('10000000-0000-0000-0000-000000000001', 'profile_view', now()),
        ('10000000-0000-0000-0000-000000000001', 'link_click', now());
    `)
    await db.exec(readFileSync('supabase/migrations/20261211144000_admin_tracked_card_analytics.sql','utf8'))
    const issue = (id: string, kind = 'order') => db.query<{id:string|null}>('select public.issue_iq_tracked_card($1,$2::uuid) as id',[kind,id]).then(r => r.rows[0].id)
    const orderId = '30000000-0000-0000-0000-000000000001'
    const token = await issue(orderId)
    expect(token).toMatch(/^[\da-f-]{36}$/i)
    expect(await issue(orderId)).toBe(token)
    expect(await issue('30000000-0000-0000-0000-000000000002')).toBeNull()
    const gift = await issue('10000000-0000-0000-0000-000000000002','gift')
    expect(gift).toMatch(/^[\da-f-]{36}$/i)
    const resolve = (id: string) => db.query<{slug:string|null}>('select public.resolve_iq_tracked_card($1::uuid) as slug',[id]).then(r => r.rows[0].slug)
    expect(await resolve(token!)).toBe('owner')
    expect(await resolve(gift!)).toBe('gift')
    await db.query('select public.record_iq_tracked_tap($1::uuid,$2)',[token,'iPhone'])
    await db.query('select public.record_iq_tracked_tap($1::uuid,$2)',[token,'Android'])
    await db.query('select public.record_iq_tracked_tap($1::uuid,$2)',[gift,'undetected'])
    const result = (await db.query<{data:{daily:{views:number;taps:number}[];cards:unknown[];devices:unknown;viewsAvailable:boolean}}>('select public.get_iq_admin_engagement() as data')).rows[0].data
    expect(result.viewsAvailable).toBe(true)
    expect(result.daily).toHaveLength(30)
    expect(result.daily.at(-1)).toMatchObject({views:1,taps:3})
    expect(result.cards[0]).toMatchObject({name:'Demo Owner',label:'IQ-TEST-1',count:2})
    expect(result.devices).toEqual({iPhone:1,Android:1,Unknown:1})
    await db.exec('set role anon')
    await expect(db.query('select public.get_iq_admin_engagement()')).rejects.toThrow(/permission denied/)
  } finally { await db.close() }
})

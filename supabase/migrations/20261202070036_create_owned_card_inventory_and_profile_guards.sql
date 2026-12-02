-- Give each account a durable collection of saved designs and physical cards.
-- This migration is additive: it does not change profile ownership, approval,
-- publication status, profile content, or public destinations.

create table if not exists public.saved_card_designs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.user_accounts(id) on delete restrict,
  design_id text not null check (design_id ~ '^IQD-[A-Za-z0-9]{6,32}$'),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, design_id)
);

create index if not exists saved_card_designs_owner_updated_idx
  on public.saved_card_designs(owner_id, updated_at desc);

create table if not exists public.physical_cards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.user_accounts(id) on delete restrict,
  profile_id uuid references public.profiles(id) on delete restrict,
  order_id uuid references public.paid_orders(id) on delete restrict unique,
  design_id text,
  acquisition_type text not null check (acquisition_type in ('gifted', 'purchased')),
  material text,
  core text,
  printed_name text,
  card_configuration jsonb not null default '{}'::jsonb check (jsonb_typeof(card_configuration) = 'object'),
  card_snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(card_snapshot) = 'object'),
  fulfillment_status text not null default 'unfulfilled'
    check (fulfillment_status in ('unfulfilled', 'awaiting_profile', 'in_production', 'shipped', 'delivered', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists physical_cards_owner_created_idx
  on public.physical_cards(owner_id, created_at desc);
create index if not exists physical_cards_profile_idx
  on public.physical_cards(profile_id) where profile_id is not null;
create unique index if not exists physical_cards_one_gift_per_profile_idx
  on public.physical_cards(profile_id)
  where acquisition_type = 'gifted' and profile_id is not null;

alter table public.saved_card_designs enable row level security;
alter table public.physical_cards enable row level security;
revoke all on public.saved_card_designs, public.physical_cards from public, anon;
revoke all on public.saved_card_designs, public.physical_cards from authenticated;
grant select on public.saved_card_designs, public.physical_cards to authenticated;
grant all on public.saved_card_designs, public.physical_cards to service_role;

drop policy if exists "owners read their saved card designs" on public.saved_card_designs;
create policy "owners read their saved card designs"
  on public.saved_card_designs for select to authenticated
  using (owner_id = (select auth.uid()));
drop policy if exists "owners read their physical cards" on public.physical_cards;
create policy "owners read their physical cards"
  on public.physical_cards for select to authenticated
  using (owner_id = (select auth.uid()));

-- Preserve every existing claimed design before the app switches to the
-- collection model. Existing rows remain in their source tables as recovery data.
insert into public.saved_card_designs(owner_id, design_id, payload, created_at, updated_at)
select owner_id, design_id, design_payload, coalesce(claimed_at, created_at), coalesce(claimed_at, created_at)
from public.registration_intents
where owner_id is not null and status = 'claimed'
on conflict (owner_id, design_id) do nothing;

insert into public.saved_card_designs(owner_id, design_id, payload, created_at, updated_at)
select owner_id, design_id, payload, coalesce(claimed_at, created_at), coalesce(claimed_at, created_at)
from public.checkout_handoffs
where owner_id is not null and claimed_at is not null
on conflict (owner_id, design_id) do nothing;

-- Existing completed purchases become inventory records. The trigger below
-- keeps the inventory row in step with later payment, profile-confirmation,
-- and fulfillment updates.
insert into public.physical_cards(
  owner_id, profile_id, order_id, design_id, acquisition_type, material, core,
  printed_name, card_configuration, card_snapshot, fulfillment_status
)
select o.owner_id, o.profile_id, o.id, o.design_id, 'purchased',
  o.card_snapshot #>> '{configuration,material}',
  o.card_snapshot #>> '{configuration,core}',
  o.card_snapshot #>> '{configuration,identity,name}',
  coalesce(o.card_snapshot -> 'configuration', '{}'::jsonb), o.card_snapshot, o.fulfillment_status
from public.paid_orders o
where o.payment_status = 'paid'
on conflict (order_id) do nothing;

-- Gift claims already represent a card/profile given to the recipient. Create
-- an inventory row without editing the approved profile itself.
insert into public.physical_cards(owner_id, profile_id, acquisition_type, card_configuration, card_snapshot, fulfillment_status)
select gc.claimed_by, p.id, 'gifted', '{}'::jsonb,
  jsonb_build_object('giftProfileId', p.id, 'slug', p.slug), 'delivered'
from public.profile_gift_claims gc
join public.profiles p on p.id = gc.profile_id and p.owner_id = gc.claimed_by
where gc.status = 'claimed' and gc.claimed_by is not null
on conflict (profile_id) where acquisition_type = 'gifted' and profile_id is not null do nothing;

create or replace function public.sync_paid_order_physical_card()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_configuration jsonb := coalesce(new.card_snapshot -> 'configuration', '{}'::jsonb);
begin
  if new.payment_status = 'paid' then
    insert into public.physical_cards (
      owner_id, profile_id, order_id, design_id, acquisition_type, material, core,
      printed_name, card_configuration, card_snapshot, fulfillment_status
    ) values (
      new.owner_id, new.profile_id, new.id, new.design_id, 'purchased',
      v_configuration ->> 'material', v_configuration ->> 'core',
      v_configuration #>> '{identity,name}', v_configuration, new.card_snapshot,
      new.fulfillment_status
    )
    on conflict (order_id) do update set
      profile_id = coalesce(excluded.profile_id, public.physical_cards.profile_id),
      fulfillment_status = excluded.fulfillment_status,
      updated_at = pg_catalog.now();
  end if;
  return new;
end; $$;

drop trigger if exists sync_paid_order_physical_card on public.paid_orders;
create trigger sync_paid_order_physical_card
  after insert or update of payment_status, profile_id, fulfillment_status on public.paid_orders
  for each row execute function public.sync_paid_order_physical_card();

create or replace function public.sync_gift_claim_physical_card()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_profile public.profiles%rowtype;
begin
  if new.status = 'claimed' and old.status is distinct from 'claimed' and new.claimed_by is not null then
    select * into v_profile from public.profiles where id = new.profile_id;
    if found and v_profile.owner_id = new.claimed_by then
      insert into public.physical_cards(owner_id, profile_id, acquisition_type, card_configuration, card_snapshot, fulfillment_status)
      values (
        new.claimed_by, new.profile_id, 'gifted', '{}'::jsonb,
        jsonb_build_object('giftProfileId', v_profile.id, 'slug', v_profile.slug), 'delivered'
      )
      on conflict (profile_id) where acquisition_type = 'gifted' and profile_id is not null do nothing;
    end if;
  end if;
  return new;
end; $$;

drop trigger if exists sync_gift_claim_physical_card on public.profile_gift_claims;
create trigger sync_gift_claim_physical_card
  after update of status, claimed_by on public.profile_gift_claims
  for each row execute function public.sync_gift_claim_physical_card();

-- Future email-link registrations are also saved in the owned collection.
create or replace function public.claim_registration_intent(
  p_token_hash text,
  p_owner_id uuid,
  p_email text
)
returns table(status text, intent_id text)
language plpgsql security definer set search_path = '' as $$
declare
  v_intent public.registration_intents%rowtype;
begin
  select * into v_intent from public.registration_intents
  where token_hash = p_token_hash for update;
  if not found then return query select 'missing'::text, null::text; return; end if;
  if v_intent.status = 'expired' then return query select 'expired'::text, null::text; return; end if;
  if v_intent.status <> 'pending' then return query select 'already-used'::text, null::text; return; end if;
  if v_intent.expires_at <= pg_catalog.now() then
    update public.registration_intents as ri set status = 'expired'
    where ri.id = v_intent.id and ri.status = 'pending';
    return query select 'expired'::text, null::text; return;
  end if;
  if v_intent.email <> pg_catalog.lower(pg_catalog.btrim(p_email)) then
    return query select 'email-mismatch'::text, null::text; return;
  end if;
  update public.registration_intents as ri set owner_id = p_owner_id, claimed_at = pg_catalog.now(), status = 'claimed'
  where ri.id = v_intent.id and ri.status = 'pending';
  insert into public.saved_card_designs(owner_id, design_id, payload)
  values (p_owner_id, v_intent.design_id, v_intent.design_payload)
  on conflict (owner_id, design_id) do update set payload = excluded.payload, updated_at = pg_catalog.now();
  return query select 'claimed'::text, v_intent.id::text;
end; $$;

revoke all on function public.sync_paid_order_physical_card() from public, anon, authenticated;
revoke all on function public.sync_gift_claim_physical_card() from public, anon, authenticated;
revoke all on function public.claim_registration_intent(text, uuid, text) from public, anon, authenticated;
grant execute on function public.claim_registration_intent(text, uuid, text) to service_role;

notify pgrst, 'reload schema';

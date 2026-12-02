-- Repair the isolated Preview's earlier table-only card migration. This is
-- also safe after the full collection migration because every object is
-- created or replaced idempotently.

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

create or replace function public.sync_gift_claim_physical_card()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_profile public.profiles%rowtype;
begin
  if new.status = 'claimed' and old.status is distinct from 'claimed' and new.claimed_by is not null then
    select profiles.* into v_profile
    from public.profiles as profiles
    where profiles.id = new.profile_id;
    if found and v_profile.owner_id = new.claimed_by then
      insert into public.physical_cards(
        owner_id, profile_id, acquisition_type, card_configuration, card_snapshot, fulfillment_status
      ) values (
        new.claimed_by, new.profile_id, 'gifted', '{}'::jsonb,
        jsonb_build_object('giftProfileId', v_profile.id, 'slug', v_profile.slug), 'delivered'
      )
      on conflict (profile_id) where acquisition_type = 'gifted' and profile_id is not null do nothing;
    end if;
  end if;
  return new;
end; $$;

revoke all on function public.sync_gift_claim_physical_card() from public, anon, authenticated;
drop trigger if exists sync_gift_claim_physical_card on public.profile_gift_claims;
create trigger sync_gift_claim_physical_card
  after update of status, claimed_by on public.profile_gift_claims
  for each row execute function public.sync_gift_claim_physical_card();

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
  select registration_intents.* into v_intent
  from public.registration_intents
  where registration_intents.token_hash = p_token_hash
  for update;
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
  update public.registration_intents as ri
  set owner_id = p_owner_id, claimed_at = pg_catalog.now(), status = 'claimed'
  where ri.id = v_intent.id and ri.status = 'pending';
  insert into public.saved_card_designs(owner_id, design_id, payload)
  values (p_owner_id, v_intent.design_id, v_intent.design_payload)
  on conflict (owner_id, design_id) do update
    set payload = excluded.payload, updated_at = pg_catalog.now();
  return query select 'claimed'::text, v_intent.id::text;
end; $$;

revoke all on function public.claim_registration_intent(text, uuid, text) from public, anon, authenticated;
grant execute on function public.claim_registration_intent(text, uuid, text) to service_role;

notify pgrst, 'reload schema';

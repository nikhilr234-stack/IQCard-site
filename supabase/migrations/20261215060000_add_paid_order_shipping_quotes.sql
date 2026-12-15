alter table public.paid_orders add column shipping_quoted_at timestamptz;

create function public.publish_paid_order_shipping_quote(
  p_order_id uuid, p_actor_id uuid, p_postal_code text, p_shipping_paise bigint
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  quoted public.paid_orders%rowtype;
begin
  if p_shipping_paise is null or p_shipping_paise not between 0 and 10000000
    or p_postal_code is null or p_postal_code !~ '^[1-9][0-9]{5}$' then
    return false;
  end if;

  update public.paid_orders
  set shipping_paise = p_shipping_paise,
      total_paise = card_subtotal_paise + tax_paise + p_shipping_paise,
      shipping_quoted_at = now(),
      updated_at = now()
  where id = p_order_id
    and payment_status = 'pending'
    and fulfillment_status = 'unfulfilled'
    and gateway_order_id is null
    and provider_create_lease_token is null
    and shipping_quoted_at is null
    and shipping_address ->> 'postalCode' = p_postal_code
  returning * into quoted;

  if not found then return false; end if;

  insert into public.paid_order_status_events (
    order_id, event_type, source, actor_id, previous_payment_status, new_payment_status,
    previous_fulfillment_status, new_fulfillment_status, metadata
  ) values (
    quoted.id, 'delivery_quote_published', 'admin', p_actor_id, quoted.payment_status, quoted.payment_status,
    quoted.fulfillment_status, quoted.fulfillment_status, jsonb_build_object('shipping_paise', quoted.shipping_paise)
  );

  insert into public.paid_order_email_outbox (order_id, event_key, recipient, subject, body_text)
  values (
    quoted.id, 'delivery-quoted', quoted.email, 'Your IQ Card delivery quote is ready',
    'Delivery for IQ Card order ' || quoted.order_number || ' has been quoted. Sign in to your IQ Card account and open Orders to review the full total before paying.'
  );

  return true;
end;
$$;

revoke all on function public.publish_paid_order_shipping_quote(uuid, uuid, text, bigint) from public, anon, authenticated;
grant execute on function public.publish_paid_order_shipping_quote(uuid, uuid, text, bigint) to service_role;

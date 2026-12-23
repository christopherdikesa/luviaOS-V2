-- POS booking capture only. Passenger passport data and payment credentials are intentionally
-- not persisted while this workspace uses shared anonymous access.
create or replace function public.luviaos_create_pos_booking(
  p_customer_id uuid,
  p_reference text,
  p_title text,
  p_type text,
  p_currency text,
  p_total_cents integer,
  p_cost_cents integer,
  p_details jsonb
) returns uuid
language plpgsql
set search_path = ''
as $$
declare new_booking_id uuid;
begin
  if p_type not in ('FLIGHT','HOTEL') then raise exception 'Invalid booking type'; end if;
  if p_currency not in ('USD','EUR','CDF') then raise exception 'Invalid currency'; end if;
  if p_total_cents <= 0 or p_cost_cents < 0 or p_cost_cents > p_total_cents then raise exception 'Invalid booking amounts'; end if;
  if not exists (select 1 from public.luviaos_customers where id = p_customer_id) then raise exception 'Customer not found'; end if;
  insert into public.luviaos_bookings
    (reference, customer_id, type, provider, status, currency, total_cents, cost_cents, details_json)
  values
    (p_reference, p_customer_id, p_type, 'MANUAL_POS', 'CONFIRMED',
     p_currency, p_total_cents, p_cost_cents,
     coalesce(p_details, '{}'::jsonb) || jsonb_build_object('title', p_title))
  returning id into new_booking_id;
  return new_booking_id;
end;
$$;
revoke all on function public.luviaos_create_pos_booking(uuid,text,text,text,text,integer,integer,jsonb) from public;
grant execute on function public.luviaos_create_pos_booking(uuid,text,text,text,text,integer,integer,jsonb) to anon, authenticated;

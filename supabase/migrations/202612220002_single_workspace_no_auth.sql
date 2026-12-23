-- Temporary single-workspace mode for the LuviaOS prototype.
-- This migration affects only LuviaOS-owned tables; it does not touch other app tables.
-- WARNING: anon receives full CRUD access. Do not store real customer data until auth/RLS is restored.

drop function if exists public.luviaos_accept_quote(uuid);

drop policy if exists "Users manage their LuviaOS customers" on public.luviaos_customers;
drop policy if exists "Users manage their LuviaOS quotes" on public.luviaos_quotes;
drop policy if exists "Users manage their LuviaOS bookings" on public.luviaos_bookings;

alter table public.luviaos_customers drop column if exists user_id cascade;
alter table public.luviaos_quotes drop column if exists user_id cascade;
alter table public.luviaos_bookings drop column if exists user_id cascade;

create unique index if not exists luviaos_quotes_reference_uq
  on public.luviaos_quotes(reference);
create unique index if not exists luviaos_bookings_reference_uq
  on public.luviaos_bookings(reference);

alter table public.luviaos_customers enable row level security;
alter table public.luviaos_quotes enable row level security;
alter table public.luviaos_bookings enable row level security;

drop policy if exists "LuviaOS shared workspace access" on public.luviaos_customers;
drop policy if exists "LuviaOS shared workspace access" on public.luviaos_quotes;
drop policy if exists "LuviaOS shared workspace access" on public.luviaos_bookings;

create policy "LuviaOS shared workspace access" on public.luviaos_customers
  for all to anon, authenticated using (true) with check (true);
create policy "LuviaOS shared workspace access" on public.luviaos_quotes
  for all to anon, authenticated using (true) with check (true);
create policy "LuviaOS shared workspace access" on public.luviaos_bookings
  for all to anon, authenticated using (true) with check (true);

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.luviaos_customers, public.luviaos_quotes, public.luviaos_bookings to anon, authenticated;

create function public.luviaos_accept_quote(p_quote_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  q public.luviaos_quotes%rowtype;
begin
  update public.luviaos_quotes
     set status = 'ACCEPTED', updated_at = now()
   where id = p_quote_id and status <> 'ACCEPTED';

  if not found then
    return;
  end if;

  select * into q
    from public.luviaos_quotes
   where id = p_quote_id;

  insert into public.luviaos_bookings
    (reference, customer_id, type, provider, status, currency, total_cents, cost_cents, details_json)
  values
    ('R-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
     q.customer_id, 'OTHER', 'MANUAL', 'CONFIRMED', q.currency,
     q.total_cents, q.cost_cents, jsonb_build_object('title', q.title, 'quote', q.reference));
end;
$$;

revoke all on function public.luviaos_accept_quote(uuid) from public;
grant execute on function public.luviaos_accept_quote(uuid) to anon, authenticated;

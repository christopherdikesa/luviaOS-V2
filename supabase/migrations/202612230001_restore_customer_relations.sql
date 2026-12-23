-- Restore PostgREST relationships for customer embeds in quotes and bookings.
-- Scoped to LuviaOS-owned tables only.

alter table public.luviaos_quotes
  add constraint luviaos_quotes_customer_id_fkey
  foreign key (customer_id) references public.luviaos_customers(id)
  on delete set null;

alter table public.luviaos_bookings
  add constraint luviaos_bookings_customer_id_fkey
  foreign key (customer_id) references public.luviaos_customers(id)
  on delete set null;

create index if not exists luviaos_quotes_customer_id_idx
  on public.luviaos_quotes(customer_id);

create index if not exists luviaos_bookings_customer_id_idx
  on public.luviaos_bookings(customer_id);

notify pgrst, 'reload schema';

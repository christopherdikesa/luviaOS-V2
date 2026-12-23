-- LuviaOS-owned tables. Intentionally isolated from the existing luce agent schema.
create table public.luviaos_customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) >= 2),
  email text,
  phone text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.luviaos_quotes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reference text not null,
  customer_id uuid,
  title text not null,
  status text not null default 'DRAFT' check (status in ('DRAFT','SENT','ACCEPTED','LOST')),
  currency text not null default 'USD' check (currency in ('USD','EUR','CDF')),
  total_cents integer not null default 0 check (total_cents >= 0),
  cost_cents integer not null default 0 check (cost_cents >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, reference)
);

create table public.luviaos_bookings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reference text not null,
  customer_id uuid,
  type text not null,
  provider text not null default 'NUITEE',
  status text not null default 'DRAFT' check (status in ('DRAFT','CONFIRMED','PAID','CANCELLED')),
  currency text not null default 'USD' check (currency in ('USD','EUR','CDF')),
  total_cents integer not null default 0 check (total_cents >= 0),
  cost_cents integer not null default 0 check (cost_cents >= 0),
  provider_ref text,
  details_json jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, reference)
);

create unique index luviaos_customers_user_id_id_uq on public.luviaos_customers(user_id, id);
alter table public.luviaos_quotes add constraint luviaos_quotes_customer_owner_fkey
  foreign key (user_id, customer_id) references public.luviaos_customers(user_id, id) on delete set null (customer_id);
alter table public.luviaos_bookings add constraint luviaos_bookings_customer_owner_fkey
  foreign key (user_id, customer_id) references public.luviaos_customers(user_id, id) on delete set null (customer_id);

create index luviaos_customers_user_updated_idx on public.luviaos_customers(user_id, updated_at desc);
create index luviaos_quotes_user_created_idx on public.luviaos_quotes(user_id, created_at desc);
create index luviaos_bookings_user_created_idx on public.luviaos_bookings(user_id, created_at desc);

alter table public.luviaos_customers enable row level security;
alter table public.luviaos_quotes enable row level security;
alter table public.luviaos_bookings enable row level security;

create policy "Users manage their LuviaOS customers" on public.luviaos_customers
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage their LuviaOS quotes" on public.luviaos_quotes
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage their LuviaOS bookings" on public.luviaos_bookings
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.luviaos_customers, public.luviaos_quotes, public.luviaos_bookings from anon;
grant select, insert, update, delete on public.luviaos_customers, public.luviaos_quotes, public.luviaos_bookings to authenticated;

create or replace function public.luviaos_accept_quote(p_quote_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare q public.luviaos_quotes%rowtype;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  update public.luviaos_quotes
     set status = 'ACCEPTED', updated_at = now()
   where id = p_quote_id and user_id = auth.uid() and status <> 'ACCEPTED';
  if not found then return; end if;
  select * into q from public.luviaos_quotes where id = p_quote_id and user_id = auth.uid();
  insert into public.luviaos_bookings
    (user_id, reference, customer_id, type, provider, status, currency, total_cents, cost_cents, details_json)
  values
    (auth.uid(), 'R-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
     q.customer_id, 'OTHER', 'MANUAL', 'CONFIRMED', q.currency,
     q.total_cents, q.cost_cents, jsonb_build_object('title', q.title, 'quote', q.reference));
end;
$$;

revoke all on function public.luviaos_accept_quote(uuid) from public, anon;
grant execute on function public.luviaos_accept_quote(uuid) to authenticated;

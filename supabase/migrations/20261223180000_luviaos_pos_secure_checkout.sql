-- Encrypted POS passenger/checkout records. The API uses the service-role key server-side only.
create table if not exists public.luviaos_pos_secure_records (
  id uuid primary key,
  record_type text not null check (record_type in ('FLIGHT_CHECKOUT','PASSPORT_DATA')),
  payload_encrypted text not null,
  status text not null default 'CREATED',
  booking_id text,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.luviaos_pos_secure_records enable row level security;
revoke all on table public.luviaos_pos_secure_records from anon, authenticated, public;
grant all on table public.luviaos_pos_secure_records to service_role;
create index if not exists luviaos_pos_secure_records_expiry_idx
  on public.luviaos_pos_secure_records (expires_at) where expires_at is not null;
comment on table public.luviaos_pos_secure_records is
  'AES-256-GCM encrypted POS passenger and checkout payloads. Not accessible to anon/authenticated roles.';

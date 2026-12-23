alter table public.luviaos_pos_secure_records
  drop constraint if exists luviaos_pos_secure_records_record_type_check;
alter table public.luviaos_pos_secure_records
  add constraint luviaos_pos_secure_records_record_type_check
  check (record_type in ('FLIGHT_CHECKOUT','BOOKING_CHECKOUT','PASSPORT_DATA'));

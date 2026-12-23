-- Private persistence for synced mail, contacts and calendar data.
-- The Vault value "luviaos_integrations_storage_token" is provisioned separately and never committed.

create schema if not exists luviaos_private;

create table if not exists luviaos_private.integration_records (
  id bigint generated always as identity primary key,
  connected_account_id text not null,
  toolkit text not null,
  record_type text not null check (record_type in ('email','contact','event')),
  remote_id text not null,
  title text,
  summary text,
  occurred_at timestamptz,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (connected_account_id, record_type, remote_id)
);
create index if not exists integration_records_lookup_idx on luviaos_private.integration_records (record_type, occurred_at desc);
create index if not exists integration_records_account_idx on luviaos_private.integration_records (connected_account_id, record_type, occurred_at desc);

create table if not exists luviaos_private.integration_sync_state (
  connected_account_id text not null,
  toolkit text not null,
  record_type text not null check (record_type in ('email','contact','event')),
  status text not null default 'idle',
  records_count integer not null default 0,
  last_synced_at timestamptz,
  last_error text,
  cursor jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (connected_account_id, record_type)
);

alter table luviaos_private.integration_records enable row level security;
alter table luviaos_private.integration_sync_state enable row level security;
revoke all on schema luviaos_private from public, anon, authenticated;
revoke all on all tables in schema luviaos_private from public, anon, authenticated;
grant usage on schema luviaos_private to postgres, service_role;

create or replace function public.luviaos_integration_store(p_token text, p_operation text, p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_expected text;
  v_item jsonb;
  v_count integer := 0;
  v_account_id text := nullif(p_data->>'connected_account_id', '');
  v_record_type text := nullif(p_data->>'record_type', '');
  v_toolkit text := nullif(p_data->>'toolkit', '');
  v_remote_id text;
  v_occurred_at timestamptz;
begin
  select s.decrypted_secret into v_expected from vault.decrypted_secrets s
   where s.name = 'luviaos_integrations_storage_token' limit 1;
  if v_expected is null or p_token is distinct from v_expected then
    raise exception 'Unauthorized integration storage request' using errcode = '42501';
  end if;

  if p_operation = 'upsert_records' then
    if v_account_id is null or v_record_type not in ('email','contact','event') or v_toolkit is null then raise exception 'Invalid record batch'; end if;
    for v_item in select value from jsonb_array_elements(coalesce(p_data->'records', '[]'::jsonb)) loop
      v_remote_id := coalesce(nullif(v_item->>'remote_id',''), nullif(v_item->>'id',''), md5(v_item::text));
      begin v_occurred_at := nullif(v_item->>'occurred_at','')::timestamptz; exception when others then v_occurred_at := null; end;
      insert into luviaos_private.integration_records (connected_account_id,toolkit,record_type,remote_id,title,summary,occurred_at,payload,updated_at)
      values (v_account_id,v_toolkit,v_record_type,v_remote_id,nullif(v_item->>'title',''),nullif(v_item->>'summary',''),v_occurred_at,coalesce(v_item->'payload','{}'::jsonb),now())
      on conflict (connected_account_id,record_type,remote_id) do update set toolkit=excluded.toolkit,title=excluded.title,summary=excluded.summary,occurred_at=excluded.occurred_at,payload=excluded.payload,updated_at=now();
      v_count := v_count + 1;
    end loop;
    return jsonb_build_object('success',true,'upserted',v_count);
  elsif p_operation = 'get_records' then
    return jsonb_build_object('records',coalesce((select jsonb_agg(to_jsonb(r) order by r.occurred_at desc nulls last,r.updated_at desc) from (
      select id,connected_account_id,toolkit,record_type,remote_id,title,summary,occurred_at,payload,created_at,updated_at
      from luviaos_private.integration_records
      where (v_account_id is null or connected_account_id=v_account_id) and (v_record_type is null or record_type=v_record_type)
      order by occurred_at desc nulls last,updated_at desc limit least(200,greatest(1,coalesce((p_data->>'limit')::integer,100)))
    ) r),'[]'::jsonb));
  elsif p_operation = 'save_sync_state' then
    if v_account_id is null or v_record_type not in ('email','contact','event') or v_toolkit is null then raise exception 'Invalid sync state'; end if;
    insert into luviaos_private.integration_sync_state (connected_account_id,toolkit,record_type,status,records_count,last_synced_at,last_error,cursor,updated_at)
    values (v_account_id,v_toolkit,v_record_type,coalesce(nullif(p_data->>'status',''),'ok'),greatest(0,coalesce((p_data->>'records_count')::integer,0)),
      case when nullif(p_data->>'last_synced_at','') is not null then (p_data->>'last_synced_at')::timestamptz else now() end,
      nullif(p_data->>'last_error',''),coalesce(p_data->'cursor','{}'::jsonb),now())
    on conflict (connected_account_id,record_type) do update set toolkit=excluded.toolkit,status=excluded.status,records_count=excluded.records_count,last_synced_at=excluded.last_synced_at,last_error=excluded.last_error,cursor=excluded.cursor,updated_at=now();
    return jsonb_build_object('success',true);
  elsif p_operation = 'list_sync_state' then
    return jsonb_build_object('states',coalesce((select jsonb_agg(to_jsonb(s) order by s.updated_at desc) from luviaos_private.integration_sync_state s where v_account_id is null or s.connected_account_id=v_account_id),'[]'::jsonb));
  elsif p_operation = 'clear_account_data' then
    if v_account_id is null then raise exception 'connected_account_id required'; end if;
    delete from luviaos_private.integration_records where connected_account_id=v_account_id;
    get diagnostics v_count = row_count;
    delete from luviaos_private.integration_sync_state where connected_account_id=v_account_id;
    return jsonb_build_object('success',true,'deleted_records',v_count);
  else
    raise exception 'Unsupported integration storage operation';
  end if;
end
$function$;

revoke all on function public.luviaos_integration_store(text,text,jsonb) from public;
grant execute on function public.luviaos_integration_store(text,text,jsonb) to anon,authenticated,service_role;

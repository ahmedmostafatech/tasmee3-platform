-- 0000_ping.sql: Health check RPC
create or replace function public.ping()
returns timestamptz
language sql
security definer
set search_path = ''
as $$
  select clock_timestamp();
$$;

-- Grant execution to anon and authenticated
grant execute on function public.ping() to anon, authenticated;

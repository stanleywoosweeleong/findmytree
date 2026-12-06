-- pg_net (used to wake the notification sender) belongs in the "extensions"
-- schema, as Supabase recommends, not "public". It cannot be moved, so it is
-- reinstalled there; its functions stay in the "net" schema, so nothing else changes.
do $$ begin
 if exists(select 1 from pg_extension e join pg_namespace n on n.oid=e.extnamespace where e.extname='pg_net' and n.nspname='public') then
  drop extension pg_net;
  create extension pg_net schema extensions;
 end if;
exception when others then raise notice 'pg_net left as it is: %', sqlerrm; end $$;

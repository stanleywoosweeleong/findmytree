-- Keep the database small during the pilot:
-- 1. Report status "Investigating" becomes "Acknowledged" (what officers mean).
-- 2. Record when a report's status and a tree's hidden flag last changed.
-- 3. A nightly clean-up (pg_cron):
--    * trees hidden for 30 days are deleted with their observations; reports
--      about them stay but are unlinked from the deleted tree;
--    * reports resolved for 90 days lose their photo and description;
--    * feedback older than one year is deleted.

alter table public.ft_reports drop constraint ft_reports_status_check;
update public.ft_reports set status='Acknowledged' where status='Investigating';
alter table public.ft_reports add constraint ft_reports_status_check check(status in ('New','Acknowledged','Resolved'));

alter table public.ft_reports add column status_changed timestamptz not null default now();
alter table public.ft_trees add column hidden_at timestamptz;
update public.ft_trees set hidden_at=now() where hidden and hidden_at is null;

create function ft_private.stamp_changes() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if tg_table_name='ft_reports' then
  if new.status is distinct from old.status then new.status_changed:=now(); end if;
 elsif new.hidden is distinct from old.hidden then
  new.hidden_at:=case when new.hidden then now() end;
 end if;
 return new;
end $$;
revoke all on function ft_private.stamp_changes() from public,anon,authenticated;
create trigger ft_reports_status_changed before update on public.ft_reports for each row execute function ft_private.stamp_changes();
create trigger ft_trees_hidden_at before update on public.ft_trees for each row execute function ft_private.stamp_changes();

create index ft_trees_hidden_at on public.ft_trees(hidden_at) where hidden;
create index ft_reports_resolved on public.ft_reports(status_changed) where status='Resolved';

-- Runs as the database owner from pg_cron; not callable by app users.
create function ft_private.purge() returns jsonb
language plpgsql security definer set search_path='' as $$
declare gone uuid[]; n_trees integer; n_reports integer; n_feedback integer;
begin
 select coalesce(array_agg(id),'{}') into gone from public.ft_trees where hidden and hidden_at<now()-interval '30 days';
 update public.ft_reports set tree_id=null where tree_id=any(gone);
 delete from public.ft_inspections where tree_id=any(gone);
 delete from public.ft_trees where id=any(gone);
 n_trees:=cardinality(gone);

 update public.ft_reports set data=(data-'photo')||jsonb_build_object('description','Removed after 90 days')
 where status='Resolved' and status_changed<now()-interval '90 days'
   and (data ? 'photo' or data->>'description'<>'Removed after 90 days');
 get diagnostics n_reports=row_count;

 delete from public.ft_feedback where created<now()-interval '1 year';
 get diagnostics n_feedback=row_count;
 return jsonb_build_object('trees_deleted',n_trees,'reports_trimmed',n_reports,'feedback_deleted',n_feedback);
end $$;
revoke all on function ft_private.purge() from public,anon,authenticated;

-- Schedule nightly at 03:17 Malaysia time (19:17 UTC). Skipped where pg_cron
-- is not available (e.g. a plain local Postgres used for tests).
do $$
begin
 if exists(select 1 from pg_available_extensions where name='pg_cron') then
  create extension if not exists pg_cron with schema pg_catalog;
  perform cron.schedule('findmytree-nightly-purge','17 19 * * *','select ft_private.purge()');
 end if;
end $$;

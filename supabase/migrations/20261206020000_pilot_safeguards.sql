-- Safeguards for opening the pilot to real users:
-- 1. Hourly limits so one account (or a script) cannot flood the database.
-- 2. In-app feedback that only administrators can read.

-- Feedback from testers. Anyone may send it; the sender's account (if signed
-- in) is recorded so administrators can follow up, but nobody else can read it.
create table public.ft_feedback (
 id uuid primary key default gen_random_uuid(),
 created timestamptz not null default now(),
 created_by uuid default auth.uid() references auth.users(id) on delete set null,
 message text not null check(length(trim(message)) between 1 and 2000),
 contact text not null default '' check(length(contact)<=200),
 page text not null default '' check(length(page)<=200)
);
create index ft_feedback_created on public.ft_feedback(created);
create index ft_feedback_created_by on public.ft_feedback(created_by);
alter table public.ft_feedback enable row level security;
revoke all on public.ft_feedback from anon,authenticated;
grant insert(message,contact,page) on public.ft_feedback to anon,authenticated;
grant select on public.ft_feedback to authenticated;
grant all on public.ft_feedback to service_role;
create policy "Send feedback" on public.ft_feedback for insert to anon,authenticated
with check(created_by is not distinct from (select auth.uid()));
create policy "Administrators read feedback" on public.ft_feedback for select to authenticated
using((select ft_private.is_admin()));

-- Hourly limits. Argument 1: maximum rows per hour. Argument 2: 'user' counts
-- the caller's own rows; 'all' counts everyone's (for anonymous submissions).
-- A retry of a record that already exists is never blocked, so offline uploads
-- stay safe to repeat. Administrators are not limited.
create function ft_private.hourly_limit() returns trigger
language plpgsql security definer set search_path='' as $$
declare n integer; seen boolean; lim integer:=tg_argv[0]::integer;
begin
 if ft_private.is_admin() then return new; end if;
 execute format('select exists(select 1 from public.%I where id=$1)',tg_table_name) into seen using new.id;
 if seen then return new; end if;
 if tg_argv[1]='user' then
  execute format('select count(*) from public.%I where created_by=$1 and created>now()-interval ''1 hour''',tg_table_name) into n using auth.uid();
 else
  execute format('select count(*) from public.%I where created>now()-interval ''1 hour''',tg_table_name) into n;
 end if;
 if n>=lim then raise exception 'Too many submissions in the last hour. Please wait a while and try again.'; end if;
 return new;
end $$;
revoke all on function ft_private.hourly_limit() from public,anon,authenticated;

create index ft_reports_created on public.ft_reports(created);
create index ft_trees_created_by_created on public.ft_trees(created_by,created);
create index ft_inspections_created_by_created on public.ft_inspections(created_by,created);

create trigger ft_trees_hourly_limit before insert on public.ft_trees for each row execute function ft_private.hourly_limit('100','user');
create trigger ft_inspections_hourly_limit before insert on public.ft_inspections for each row execute function ft_private.hourly_limit('150','user');
create trigger ft_reports_hourly_limit before insert on public.ft_reports for each row execute function ft_private.hourly_limit('300','all');
create trigger ft_feedback_hourly_limit before insert on public.ft_feedback for each row execute function ft_private.hourly_limit('100','all');

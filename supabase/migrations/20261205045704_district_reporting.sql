-- Reporting is public and independent of the reporter's staff memberships.
alter table public.ft_reports alter column authority_id drop not null;
create policy "Administrators triage all reports" on public.ft_reports for select to authenticated
using(exists(select 1 from public.ft_admins where user_id=(select auth.uid())));
create policy "Administrators manage report routing" on public.ft_reports for update to authenticated
using(exists(select 1 from public.ft_admins where user_id=(select auth.uid())))
with check(exists(select 1 from public.ft_admins where user_id=(select auth.uid())));
grant update(authority_id) on public.ft_reports to authenticated;

create function ft_private.route_report() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.tree_id is not null then
   select authority_id into new.authority_id from public.ft_trees where id=new.tree_id;
   if not found then raise exception 'Selected tree was not found'; end if;
  elsif new.data ? 'district' then
   -- Districts and councils are not interchangeable; unknown ownership needs review.
   new.authority_id:=null;
  end if;
 elsif new.authority_id is distinct from old.authority_id then
  if not exists(select 1 from public.ft_admins where user_id=auth.uid()) then raise exception 'Only administrators can assign the responsible council'; end if;
  if new.tree_id is not null then raise exception 'A registered tree determines its responsible council'; end if;
 end if;
 return new;
end $$;
revoke all on function ft_private.route_report() from public,anon,authenticated;
create trigger ft_route_report before insert or update on public.ft_reports for each row execute function ft_private.route_report();

create function public.ft_assign_report(p_report_id uuid,p_authority_id uuid) returns uuid
language plpgsql security invoker set search_path='' as $$
declare result uuid;
begin
 if not exists(select 1 from public.ft_admins where user_id=auth.uid()) then raise exception 'Administrator access required'; end if;
 update public.ft_reports set authority_id=p_authority_id where id=p_report_id and tree_id is null returning id into result;
 if result is null then raise exception 'Report not found or already linked to a registered tree'; end if;
 return result;
end $$;
revoke all on function public.ft_assign_report(uuid,uuid) from public,anon;
grant execute on function public.ft_assign_report(uuid,uuid) to authenticated;
alter table public.ft_access_requests add column full_name text check(full_name is null or length(trim(full_name)) between 1 and 200);
grant insert(full_name) on public.ft_access_requests to authenticated;

-- Community mapping: anyone signed in with Google can map trees and record
-- observations. A council is optional. Trees without a council are labelled
-- "Community recorded"; a council that joins later takes them over with
-- ft_claim_tree. Reports about trees without a council go to administrators.

create function ft_private.is_contributor() returns boolean
language sql stable security invoker set search_path='' as $$
 select auth.uid() is not null and coalesce(auth.jwt()->'app_metadata'->>'provider','')='google'
$$;
-- Definer rights: these only answer about the caller, and anonymous visitors
-- cannot read the membership/admin tables that the read policies consult.
create function ft_private.is_admin() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.ft_admins where user_id=auth.uid())
$$;
create function ft_private.is_member(p_authority uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select p_authority is not null and exists(select 1 from public.ft_memberships where user_id=auth.uid() and authority_id=p_authority)
$$;
revoke all on function ft_private.is_contributor(),ft_private.is_admin(),ft_private.is_member(uuid) from public;
grant execute on function ft_private.is_contributor(),ft_private.is_admin(),ft_private.is_member(uuid) to anon,authenticated;

-- Trees: council optional; administrators can hide abusive or mistaken records.
alter table public.ft_trees alter column authority_id drop not null;
alter table public.ft_trees add column hidden boolean not null default false;
grant select(hidden) on public.ft_trees to anon,authenticated;

drop policy "Public tree inventory" on public.ft_trees;
create policy "Public tree inventory" on public.ft_trees for select to anon,authenticated
using(not hidden or (select ft_private.is_admin()));

drop policy "Register in assigned authority" on public.ft_trees;
create policy "Map trees" on public.ft_trees for insert to authenticated
with check(created_by=(select auth.uid()) and not hidden and (
 (authority_id is null and (select ft_private.is_contributor()))
 or authority_id in (select authority_id from public.ft_memberships where user_id=(select auth.uid()))));

drop policy "Update assigned trees" on public.ft_trees;
create policy "Update condition" on public.ft_trees for update to authenticated
using(not hidden and ((authority_id is null and (select ft_private.is_contributor()))
 or authority_id in (select authority_id from public.ft_memberships where user_id=(select auth.uid()))))
with check(not hidden and ((authority_id is null and (select ft_private.is_contributor()))
 or authority_id in (select authority_id from public.ft_memberships where user_id=(select auth.uid()))));

-- Observations (inspections): every inspection must belong to an existing tree,
-- and its council is always copied from that tree, never chosen by the client.
alter table public.ft_inspections alter column authority_id drop not null;
alter table public.ft_inspections add constraint ft_inspections_tree_exists foreign key(tree_id) references public.ft_trees(id);

create function ft_private.inspection_authority() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 select authority_id into new.authority_id from public.ft_trees where id=new.tree_id;
 if not found then raise exception 'Tree not found'; end if;
 return new;
end $$;
revoke all on function ft_private.inspection_authority() from public,anon,authenticated;
create trigger ft_inspection_authority before insert on public.ft_inspections for each row execute function ft_private.inspection_authority();

-- Community observations are public, like community trees. Council observations
-- stay with the council. Authorship (created_by) is not exposed to clients.
revoke select on public.ft_inspections from authenticated;
grant select(id,tree_id,authority_id,created,condition,notes,photo,recorded_at) on public.ft_inspections to anon,authenticated;
drop policy "Read assigned inspections" on public.ft_inspections;
create policy "Public community observations" on public.ft_inspections for select to anon
using(authority_id is null);
create policy "Read observations" on public.ft_inspections for select to authenticated
using(authority_id is null or (select ft_private.is_admin())
 or authority_id in (select authority_id from public.ft_memberships where user_id=(select auth.uid())));

drop policy "Inspect assigned trees" on public.ft_inspections;
create policy "Record observations" on public.ft_inspections for insert to authenticated
with check(created_by=(select auth.uid()) and (
 (authority_id is null and (select ft_private.is_contributor()))
 or authority_id in (select authority_id from public.ft_memberships where user_id=(select auth.uid()))));

-- Reports follow their tree's council. Linked to a community tree, a report has
-- no council and appears in administrator triage.
create or replace function ft_private.route_report() returns trigger language plpgsql security invoker set search_path='' as $$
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
  if new.tree_id is not null then
   if new.authority_id is distinct from (select authority_id from public.ft_trees where id=new.tree_id) then raise exception 'A registered tree determines its responsible council'; end if;
  elsif not ft_private.is_admin() then raise exception 'Only administrators can assign the responsible council';
  end if;
 end if;
 return new;
end $$;

-- A council takes over a community tree, with its observations and reports.
-- Definer rights are needed because these columns are not client-updatable;
-- the caller must belong to the council (or be an administrator).
create function public.ft_claim_tree(p_tree_id uuid,p_authority_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
begin
 if p_authority_id is null or not exists(select 1 from public.ft_authorities where id=p_authority_id) then raise exception 'Choose a council'; end if;
 if not (ft_private.is_member(p_authority_id) or ft_private.is_admin()) then raise exception 'Council access required'; end if;
 update public.ft_trees set authority_id=p_authority_id where id=p_tree_id and authority_id is null and not hidden;
 if not found then raise exception 'Tree not found or already managed by a council'; end if;
 update public.ft_inspections set authority_id=p_authority_id where tree_id=p_tree_id and authority_id is null;
 update public.ft_reports set authority_id=p_authority_id where tree_id=p_tree_id and authority_id is null;
 return p_tree_id;
end $$;
revoke all on function public.ft_claim_tree(uuid,uuid) from public,anon;
grant execute on function public.ft_claim_tree(uuid,uuid) to authenticated;

create function public.ft_set_tree_hidden(p_tree_id uuid,p_hidden boolean) returns uuid
language plpgsql security definer set search_path='' as $$
begin
 if not ft_private.is_admin() then raise exception 'Administrator access required'; end if;
 update public.ft_trees set hidden=coalesce(p_hidden,true) where id=p_tree_id;
 if not found then raise exception 'Tree not found'; end if;
 return p_tree_id;
end $$;
revoke all on function public.ft_set_tree_hidden(uuid,boolean) from public,anon;
grant execute on function public.ft_set_tree_hidden(uuid,boolean) to authenticated;

-- Public summary of the reports about one visible tree: what, when, status and
-- whether a council has it. Descriptions, photos and contact details stay private.
create function public.ft_tree_reports(p_tree_id uuid)
returns table(id uuid,created timestamptz,status text,problem text,council text)
language sql stable security definer set search_path='' as $$
 select r.id,r.created,r.status,r.data->>'problem',a.name
 from public.ft_reports r
 join public.ft_trees t on t.id=r.tree_id and not t.hidden
 left join public.ft_authorities a on a.id=r.authority_id
 where r.tree_id=p_tree_id
 order by r.created desc
 limit 50
$$;
revoke all on function public.ft_tree_reports(uuid) from public;
grant execute on function public.ft_tree_reports(uuid) to anon,authenticated;

-- Offline uploads: an empty council means a community record.
create or replace function public.ft_sync_record(p_id uuid,p_kind text,p_data jsonb,p_recorded_at timestamptz)
returns uuid language plpgsql security invoker set search_path='' as $$
declare tid uuid;
begin
 if p_recorded_at is null or p_recorded_at > now()+interval '5 minutes' then raise exception 'Device time is ahead. Correct the device clock before syncing.'; end if;
 if p_kind='trees' then
  -- RLS checks INSERT even on a retry. A caller cannot use this to change ownership.
  insert into public.ft_trees(id,authority_id,lat,lng,condition,condition_recorded_at,data)
  values(p_id,nullif(p_data->>'authority_id','')::uuid,(p_data->>'lat')::float8,(p_data->>'lng')::float8,p_data->>'condition',p_recorded_at,p_data - array['authority_id','lat','lng','condition'])
  on conflict(id) do nothing;
 elsif p_kind='reports' then
  insert into public.ft_reports(id,authority_id,tree_id,lat,lng,data)
  values(p_id,nullif(p_data->>'authority_id','')::uuid,nullif(p_data->>'tree_id','')::uuid,(p_data->>'lat')::float8,(p_data->>'lng')::float8,p_data - array['authority_id','tree_id','lat','lng'])
  on conflict do nothing;
 elsif p_kind='inspections' then
  tid:=(p_data->>'tree_id')::uuid;
  perform 1 from public.ft_trees where id=tid for update;
  if not found then raise exception 'Sync the tree registration before its inspection.'; end if;
  insert into public.ft_inspections(id,tree_id,condition,notes,photo,recorded_at)
  values(p_id,tid,p_data->>'condition',p_data->>'notes',coalesce(p_data->>'photo',''),p_recorded_at)
  on conflict(id) do nothing;
  if found then
    -- An older offline observation must not replace a newer condition.
    update public.ft_trees set condition=p_data->>'condition',condition_recorded_at=p_recorded_at
    where id=tid and condition_recorded_at<=p_recorded_at;
  end if;
 else raise exception 'Unsupported offline record type';
 end if;
 return p_id;
end $$;

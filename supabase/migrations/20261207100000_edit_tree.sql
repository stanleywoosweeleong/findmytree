-- Correcting tree records. Trees mapped by the public often lack a road,
-- landmark or council. Administrators may edit any tree; council staff may edit
-- their council's trees and community trees in their council's state (the
-- ones they could take over). Only administrators move a tree to another
-- council. Every change is kept in ft_tree_edits (who, when, before and after).
create table public.ft_tree_edits(
 id bigint generated always as identity primary key,
 tree_id uuid not null references public.ft_trees(id) on delete cascade,
 edited_by uuid references auth.users(id) on delete set null,
 edited_at timestamptz not null default now(),
 changes jsonb not null
);
create index ft_tree_edits_tree on public.ft_tree_edits(tree_id);
alter table public.ft_tree_edits enable row level security;
revoke all on public.ft_tree_edits from anon,authenticated;
grant select on public.ft_tree_edits to authenticated;
create policy "Staff read tree edits" on public.ft_tree_edits for select to authenticated
using((select ft_private.is_admin()) or exists(select 1 from public.ft_trees t where t.id=tree_id and ft_private.is_member(t.authority_id)));

-- A tree's inspections and reports are tied to its council; when an
-- administrator moves the tree to another council they move with it.
alter table public.ft_inspections drop constraint ft_inspections_tree_id_authority_id_fkey,
 add constraint ft_inspections_tree_id_authority_id_fkey foreign key(tree_id,authority_id) references public.ft_trees(id,authority_id) on update cascade;
alter table public.ft_reports drop constraint ft_reports_tree_id_authority_id_fkey,
 add constraint ft_reports_tree_id_authority_id_fkey foreign key(tree_id,authority_id) references public.ft_trees(id,authority_id) on update cascade;

create function ft_private.can_edit_tree(p_authority uuid,p_state text) returns boolean
language sql stable security definer set search_path='' as $$
 select ft_private.is_admin()
  or (p_authority is not null and ft_private.is_member(p_authority))
  or (p_authority is null and exists(select 1 from public.ft_memberships m join public.ft_authorities a on a.id=m.authority_id
       where m.user_id=auth.uid() and (a.state='' or coalesce(p_state,'')='' or a.state=p_state)))
$$;
revoke all on function ft_private.can_edit_tree(uuid,text) from public;
grant execute on function ft_private.can_edit_tree(uuid,text) to authenticated;

-- p_details: any of road, landmark, town, district, state, species, planted
-- (an empty value clears it). p_authority_id: the council to look after the
-- tree, or null to leave it as it is.
create function public.ft_edit_tree(p_tree_id uuid,p_details jsonb,p_authority_id uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare t public.ft_trees; k text; v jsonb; nv text; ov text; nxt jsonb; changes jsonb:='{}';
 new_council uuid; council_state text; council_name text; old_name text;
begin
 if auth.uid() is null then raise exception 'Sign in to edit trees'; end if;
 if p_details is null then p_details:='{}'; end if;
 if jsonb_typeof(p_details)<>'object' then raise exception 'Invalid details'; end if;
 select * into t from public.ft_trees where id=p_tree_id for update;
 if not found then raise exception 'Tree not found'; end if;
 if not ft_private.can_edit_tree(t.authority_id,t.data->>'state') then
  raise exception 'Only administrators and staff of the council looking after this tree can edit it';
 end if;
 nxt:=t.data;
 for k,v in select * from jsonb_each(p_details) loop
  if k not in ('road','landmark','town','district','state','species','planted') then raise exception 'This detail cannot be edited: %',k; end if;
  if jsonb_typeof(v)<>'string' then raise exception 'Invalid value for %',k; end if;
  nv:=nullif(btrim(v#>>'{}'),'');
  if length(coalesce(nv,''))>300 then raise exception 'Keep each detail to 300 characters'; end if;
  -- Same rules as a new record: road and landmark read "Not recorded", the town
  -- falls back to the district, and the district is required.
  if nv is null and k in ('road','landmark') then nv:='Not recorded'; end if;
  if nv is null and k='town' then nv:=coalesce(nullif(btrim(coalesce(p_details->>'district','')),''),t.data->>'district'); end if;
  if nv is null and k='district' then raise exception 'Choose the district'; end if;
  ov:=nullif(btrim(coalesce(t.data->>k,'')),'');
  if nv is distinct from ov then
   changes:=changes||jsonb_build_object(k,jsonb_build_object('from',nullif(ov,'Not recorded'),'to',nullif(nv,'Not recorded')));
   nxt:=case when nv is null then nxt-k else nxt||jsonb_build_object(k,nv) end;
  end if;
 end loop;

 new_council:=coalesce(p_authority_id,t.authority_id);
 if new_council is distinct from t.authority_id then
  -- Taking over a community tree is open to its staff; moving a tree between councils is not.
  if not (ft_private.is_admin() or (t.authority_id is null and ft_private.is_member(new_council))) then
   raise exception 'Only administrators can move a tree to another council';
  end if;
  select name into council_name from public.ft_authorities where id=new_council;
  if not found then raise exception 'Choose a council'; end if;
  select name into old_name from public.ft_authorities where id=t.authority_id;
  changes:=changes||jsonb_build_object('council',jsonb_build_object('from',old_name,'to',council_name));
 end if;
 if changes='{}' then return p_tree_id; end if;

 -- A council looks after trees in its own state (as in ft_claim_tree).
 if new_council is not null and (changes ? 'state' or changes ? 'council') then
  select state into council_state from public.ft_authorities where id=new_council;
  if coalesce(council_state,'')<>'' and coalesce(nxt->>'state','')<>'' and council_state<>nxt->>'state' then
   raise exception 'This tree is in %, outside the state of its council (%).',nxt->>'state',council_state;
  end if;
 end if;

 update public.ft_trees set data=nxt,authority_id=new_council where id=p_tree_id;
 if new_council is distinct from t.authority_id then
  -- The tree's notes and reports go with it to the council now looking after it.
  update public.ft_inspections set authority_id=new_council where tree_id=p_tree_id and authority_id is not distinct from t.authority_id;
  update public.ft_reports set authority_id=new_council where tree_id=p_tree_id and authority_id is not distinct from t.authority_id;
 end if;
 insert into public.ft_tree_edits(tree_id,edited_by,changes) values(p_tree_id,auth.uid(),changes);
 return p_tree_id;
end $$;
revoke all on function public.ft_edit_tree(uuid,jsonb,uuid) from public,anon;
grant execute on function public.ft_edit_tree(uuid,jsonb,uuid) to authenticated;

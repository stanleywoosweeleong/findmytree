-- Hidden trees take their observations with them. Hiding a wrong record hid the
-- tree, but its observation notes and photos stayed readable to the public
-- (community trees) and to council staff (council trees). Both read policies now
-- also require the parent tree to be visible. Administrators still see
-- everything, so they can review a hidden record before it is purged.
drop policy "Public community observations" on public.ft_inspections;
create policy "Public community observations" on public.ft_inspections for select to anon
using(authority_id is null
 and exists(select 1 from public.ft_trees t where t.id=tree_id and not t.hidden));

drop policy "Read observations" on public.ft_inspections;
create policy "Read observations" on public.ft_inspections for select to authenticated
using((select ft_private.is_admin())
 or (exists(select 1 from public.ft_trees t where t.id=tree_id and not t.hidden)
  and (authority_id is null
   or authority_id in (select authority_id from public.ft_memberships where user_id=(select auth.uid())))));

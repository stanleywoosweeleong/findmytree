-- A council may only take over community trees in its own state. Applies to
-- administrators too: a tree in Pahang never becomes a Selangor council's.
create or replace function public.ft_claim_tree(p_tree_id uuid,p_authority_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare council_state text; tree_state text;
begin
 select state into council_state from public.ft_authorities where id=p_authority_id;
 if p_authority_id is null or not found then raise exception 'Choose a council'; end if;
 if not (ft_private.is_member(p_authority_id) or ft_private.is_admin()) then raise exception 'Council access required'; end if;
 select data->>'state' into tree_state from public.ft_trees where id=p_tree_id;
 if coalesce(council_state,'')<>'' and coalesce(tree_state,'')<>'' and council_state<>tree_state then
  raise exception 'This tree is in %, outside this council''s state (%).',tree_state,council_state;
 end if;
 update public.ft_trees set authority_id=p_authority_id where id=p_tree_id and authority_id is null and not hidden;
 if not found then raise exception 'Tree not found or already managed by a council'; end if;
 update public.ft_inspections set authority_id=p_authority_id where tree_id=p_tree_id and authority_id is null;
 update public.ft_reports set authority_id=p_authority_id where tree_id=p_tree_id and authority_id is null;
 return p_tree_id;
end $$;

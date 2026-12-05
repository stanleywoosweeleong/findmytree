-- A refused planting claim no longer blocks its tree from uploading.
-- Before: the tree and its claim were inserted together, so a claim refused by
-- the rules rolled back the tree too and the device retried forever.
create or replace function public.ft_sync_record(p_id uuid,p_kind text,p_data jsonb,p_recorded_at timestamptz)
returns uuid language plpgsql security invoker set search_path='' as $$
declare tid uuid;
begin
 if p_recorded_at is null or p_recorded_at > now()+interval '5 minutes' then raise exception 'Device time is ahead. Correct the device clock before syncing.'; end if;
 if p_kind='trees' then
  -- RLS checks INSERT even on a retry. A caller cannot use this to change ownership.
  insert into public.ft_trees(id,authority_id,lat,lng,condition,condition_recorded_at,data)
  values(p_id,nullif(p_data->>'authority_id','')::uuid,(p_data->>'lat')::float8,(p_data->>'lng')::float8,p_data->>'condition',p_recorded_at,
   p_data - array['authority_id','lat','lng','condition','planted_by_me','planter_name','planted_on'])
  on conflict(id) do nothing;
  if p_data->>'planted_by_me'='yes' then
   -- A claim the rules refuse (GPS worse than 30 m, no photo, a bad name or
   -- date) must not roll back the tree: the tree is saved, the claim is not,
   -- and the app tells the planter after upload.
   begin
    insert into public.ft_plantings(tree_id,planter_name,planted_on)
    values(p_id,p_data->>'planter_name',coalesce(nullif(p_data->>'planted_on','')::date,(p_recorded_at at time zone 'Asia/Kuala_Lumpur')::date))
    on conflict(tree_id) do nothing;
   exception when insufficient_privilege or check_violation or not_null_violation or invalid_datetime_format or datetime_field_overflow or string_data_right_truncation then
    null;
   end;
  end if;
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

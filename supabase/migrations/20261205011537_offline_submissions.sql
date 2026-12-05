-- Client-generated UUIDs make retries safe after ambiguous network failures.
alter table public.ft_trees add column condition_recorded_at timestamptz not null default now();
alter table public.ft_inspections add column recorded_at timestamptz not null default now();
grant insert(id,condition_recorded_at),update(condition_recorded_at) on public.ft_trees to authenticated;
grant select(condition_recorded_at) on public.ft_trees to anon,authenticated;
grant insert(id,recorded_at) on public.ft_inspections to authenticated;

create function public.ft_sync_record(p_id uuid,p_kind text,p_data jsonb,p_recorded_at timestamptz)
returns uuid language plpgsql security invoker set search_path='' as $$
declare aid uuid; tid uuid; existing record;
begin
 if p_recorded_at is null or p_recorded_at > now()+interval '5 minutes' then raise exception 'Device time is ahead. Correct the device clock before syncing.'; end if;
 if p_kind='trees' then
  -- RLS checks INSERT even on a retry. A caller cannot use this to change ownership.
  insert into public.ft_trees(id,authority_id,lat,lng,condition,condition_recorded_at,data)
  values(p_id,(p_data->>'authority_id')::uuid,(p_data->>'lat')::float8,(p_data->>'lng')::float8,p_data->>'condition',p_recorded_at,p_data - array['authority_id','lat','lng','condition'])
  on conflict(id) do nothing;
 elsif p_kind='reports' then
  insert into public.ft_reports(id,authority_id,tree_id,lat,lng,data)
  values(p_id,(p_data->>'authority_id')::uuid,nullif(p_data->>'tree_id','')::uuid,(p_data->>'lat')::float8,(p_data->>'lng')::float8,p_data - array['authority_id','tree_id','lat','lng'])
  on conflict do nothing;
 elsif p_kind='inspections' then
  tid:=(p_data->>'tree_id')::uuid;
  select authority_id into aid from public.ft_trees where id=tid for update;
  if aid is null then raise exception 'Sync the tree registration before its inspection.'; end if;
  insert into public.ft_inspections(id,tree_id,authority_id,condition,notes,photo,recorded_at)
  values(p_id,tid,aid,p_data->>'condition',p_data->>'notes',coalesce(p_data->>'photo',''),p_recorded_at)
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
revoke all on function public.ft_sync_record(uuid,text,jsonb,timestamptz) from public;
grant execute on function public.ft_sync_record(uuid,text,jsonb,timestamptz) to anon,authenticated;

-- Preserve ordering for older online clients too.
create or replace function public.ft_record_inspection(p_tree_id uuid,p_condition text,p_notes text,p_photo text default '')
returns uuid language sql security invoker set search_path='' as $$
 select public.ft_sync_record(gen_random_uuid(),'inspections',jsonb_build_object('tree_id',p_tree_id,'condition',p_condition,'notes',p_notes,'photo',p_photo),now());
$$;

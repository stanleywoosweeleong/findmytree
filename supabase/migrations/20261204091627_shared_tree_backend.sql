create schema if not exists ft_private;
grant usage on schema ft_private to anon,authenticated;
create function ft_private.valid_details(value jsonb) returns boolean
language plpgsql immutable security invoker set search_path='' as $$
declare k text; v jsonb;
begin
  if jsonb_typeof(value)<>'object' then return false; end if;
  for k,v in select * from jsonb_each(value) loop
    if jsonb_typeof(v)<>'string' then return false; end if;
    if k='photo' then
      if length(value->>k)>1500000 or ((value->>k)<>'' and (value->>k) !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$') then return false; end if;
    elsif length(value->>k)>1000 then return false;
    end if;
  end loop;
  return true;
end $$;
revoke all on function ft_private.valid_details(jsonb) from public;
grant execute on function ft_private.valid_details(jsonb) to anon,authenticated;
-- Separate FindMyTree tables; authorization comes from administrator-managed membership.
create table public.ft_authorities (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(name) between 1 and 200),
  state text not null default ''
);
create table public.ft_memberships (
  user_id uuid not null references auth.users(id) on delete cascade,
  authority_id uuid not null references public.ft_authorities(id),
  primary key(user_id, authority_id)
);
create table public.ft_trees (
  id uuid primary key default gen_random_uuid(),
  authority_id uuid not null references public.ft_authorities(id),
  created timestamptz not null default now(),
  created_by uuid not null default auth.uid() references auth.users(id),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  condition text not null check (condition in ('Healthy','Monitor','Needs attention','Dead / removed')),
  data jsonb not null check (ft_private.valid_details(data) and octet_length(data::text) < 1550000
    and length(coalesce(data->>'road','')) between 1 and 300
    and length(coalesce(data->>'landmark','')) between 1 and 300
    and length(coalesce(data->>'district','')) between 1 and 300
    and length(coalesce(data->>'town','')) between 1 and 300),
  unique(id,authority_id)
);
create table public.ft_inspections (
  id uuid primary key default gen_random_uuid(),
  tree_id uuid not null,
  authority_id uuid not null,
  created timestamptz not null default now(),
  created_by uuid not null default auth.uid() references auth.users(id),
  condition text not null check (condition in ('Healthy','Monitor','Needs attention','Dead / removed')),
  notes text not null check (length(notes) between 1 and 1000),
  photo text not null default '' check (length(photo)<1500000),
  foreign key(tree_id,authority_id) references public.ft_trees(id,authority_id)
);
create table public.ft_reports (
  id uuid primary key default gen_random_uuid(),
  authority_id uuid not null references public.ft_authorities(id),
  tree_id uuid,
  created timestamptz not null default now(),
  status text not null default 'New' check(status in ('New','Investigating','Resolved')),
  lat double precision not null check(lat between -90 and 90),
  lng double precision not null check(lng between -180 and 180),
  data jsonb not null check(ft_private.valid_details(data) and octet_length(data::text)<1550000
    and length(coalesce(data->>'road','')) between 1 and 300
    and length(coalesce(data->>'landmark','')) between 1 and 300
    and length(coalesce(data->>'problem','')) between 1 and 100
    and length(coalesce(data->>'description','')) between 1 and 1000),
  foreign key(tree_id,authority_id) references public.ft_trees(id,authority_id)
);
create index ft_trees_authority on public.ft_trees(authority_id);
create index ft_trees_created_by on public.ft_trees(created_by);
create index ft_inspections_tree on public.ft_inspections(tree_id,authority_id);
create index ft_inspections_authority on public.ft_inspections(authority_id);
create index ft_inspections_created_by on public.ft_inspections(created_by);
create index ft_reports_tree on public.ft_reports(tree_id,authority_id);
create index ft_reports_authority_status on public.ft_reports(authority_id,status);
create index ft_memberships_authority on public.ft_memberships(authority_id);

alter table public.ft_authorities enable row level security;
alter table public.ft_memberships enable row level security;
alter table public.ft_trees enable row level security;
alter table public.ft_inspections enable row level security;
alter table public.ft_reports enable row level security;
revoke all on public.ft_authorities, public.ft_memberships, public.ft_trees, public.ft_inspections, public.ft_reports from anon, authenticated;
grant select on public.ft_authorities to anon, authenticated;
grant select(id,authority_id,created,lat,lng,condition,data) on public.ft_trees to anon, authenticated;
grant select on public.ft_memberships, public.ft_inspections, public.ft_reports to authenticated;
grant insert(authority_id,lat,lng,condition,data) on public.ft_trees to authenticated;
grant update(condition) on public.ft_trees to authenticated;
grant insert(tree_id,authority_id,condition,notes,photo) on public.ft_inspections to authenticated;
grant insert(id,authority_id,tree_id,lat,lng,data) on public.ft_reports to anon, authenticated;
grant update(status) on public.ft_reports to authenticated;
grant all on public.ft_authorities, public.ft_memberships, public.ft_trees, public.ft_inspections, public.ft_reports to service_role;

create policy "Authority directory" on public.ft_authorities for select to anon, authenticated using(true);
create policy "Own membership only" on public.ft_memberships for select to authenticated using(user_id=(select auth.uid()));
create policy "Public tree inventory" on public.ft_trees for select to anon, authenticated using(true);
create policy "Register in assigned authority" on public.ft_trees for insert to authenticated
with check(created_by=(select auth.uid()) and authority_id in (select authority_id from public.ft_memberships where user_id=(select auth.uid())));
create policy "Update assigned trees" on public.ft_trees for update to authenticated
using(authority_id in (select authority_id from public.ft_memberships where user_id=(select auth.uid())))
with check(authority_id in (select authority_id from public.ft_memberships where user_id=(select auth.uid())));
create policy "Read assigned inspections" on public.ft_inspections for select to authenticated
using(authority_id in (select authority_id from public.ft_memberships where user_id=(select auth.uid())));
create policy "Inspect assigned trees" on public.ft_inspections for insert to authenticated
with check(created_by=(select auth.uid()) and authority_id in (select authority_id from public.ft_memberships where user_id=(select auth.uid())));
create policy "Submit public concern" on public.ft_reports for insert to anon, authenticated with check(status='New');
create policy "Read assigned reports" on public.ft_reports for select to authenticated
using(authority_id in (select authority_id from public.ft_memberships where user_id=(select auth.uid())));
create policy "Triage assigned reports" on public.ft_reports for update to authenticated
using(authority_id in (select authority_id from public.ft_memberships where user_id=(select auth.uid())))
with check(authority_id in (select authority_id from public.ft_memberships where user_id=(select auth.uid())));

-- Invoker rights preserve all RLS checks. Both changes commit together or neither does.
create function public.ft_record_inspection(p_tree_id uuid,p_condition text,p_notes text,p_photo text default '')
returns uuid language plpgsql security invoker set search_path='' as $$
declare result uuid; aid uuid;
begin
  select authority_id into aid from public.ft_trees where id=p_tree_id for update;
  if aid is null then raise exception 'Tree not found'; end if;
  insert into public.ft_inspections(tree_id,authority_id,condition,notes,photo)
    values(p_tree_id,aid,p_condition,p_notes,p_photo) returning id into result;
  update public.ft_trees set condition=p_condition where id=p_tree_id;
  if not found then raise exception 'Authority access denied'; end if;
  return result;
end $$;
revoke all on function public.ft_record_inspection(uuid,text,text,text) from public,anon;
grant execute on function public.ft_record_inspection(uuid,text,text,text) to authenticated;

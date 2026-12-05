-- Plantings: a person who planted a tree claims it when registering it, gives it
-- a nickname, and is acknowledged by the council for that tree (or an
-- administrator for community trees). Acknowledged planters get a digital
-- certificate that only they (and administrators) can see. The planter's name
-- and account are never public; the public sees only "planted by a community
-- member" and the planting date.

alter table public.ft_trees add constraint ft_trees_nickname_length check(length(coalesce(data->>'nickname',''))<=40);

create sequence public.ft_certificate_seq;
revoke all on sequence public.ft_certificate_seq from public,anon,authenticated;

create table public.ft_plantings (
 tree_id uuid primary key references public.ft_trees(id) on delete cascade, -- one planter per tree
 planter uuid not null default auth.uid() references auth.users(id) on delete cascade,
 planter_name text not null check(length(trim(planter_name)) between 2 and 80),
 planted_on date not null check(planted_on<=current_date+1 and planted_on>date '1990-01-01'),
 created timestamptz not null default now(),
 status text not null default 'Pending' check(status in ('Pending','Acknowledged','Not verified')),
 review_note text not null default '' check(length(review_note)<=300),
 reviewed_by uuid references auth.users(id) on delete set null,
 reviewed_at timestamptz,
 acknowledged_by text not null default '',
 certificate_no text unique
);
create index ft_plantings_planter on public.ft_plantings(planter);
create index ft_plantings_pending on public.ft_plantings(status) where status='Pending';
alter table public.ft_plantings enable row level security;
revoke all on public.ft_plantings from anon,authenticated;
grant select on public.ft_plantings to authenticated;
grant insert(tree_id,planter_name,planted_on) on public.ft_plantings to authenticated;
grant update(planter_name) on public.ft_plantings to authenticated;
grant all on public.ft_plantings to service_role;

-- The planter sees their own; reviewers see claims for trees they look after.
create policy "Planters and reviewers read plantings" on public.ft_plantings for select to authenticated
using(planter=(select auth.uid()) or (select ft_private.is_admin())
 or exists(select 1 from public.ft_trees t where t.id=tree_id and ft_private.is_member(t.authority_id)));

-- Only the person who registered the tree can claim it, with a photo and phone
-- GPS accurate to 30 m.
-- Definer rights: who registered a tree (created_by) is not readable by clients.
create function ft_private.can_claim_planting(p_tree_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.ft_trees t where t.id=p_tree_id and t.created_by=auth.uid() and not t.hidden
  and coalesce(t.data->>'photo','')<>''
  and coalesce(t.data->>'accuracy','') ~ '^[0-9]+(\.[0-9]+)?$' and (t.data->>'accuracy')::numeric<=30)
$$;
revoke all on function ft_private.can_claim_planting(uuid) from public,anon;
grant execute on function ft_private.can_claim_planting(uuid) to authenticated;
create policy "Claim my planting" on public.ft_plantings for insert to authenticated
with check(planter=(select auth.uid()) and (select ft_private.is_contributor()) and ft_private.can_claim_planting(tree_id));

-- Planters may correct the spelling of their name on the certificate.
create policy "Correct my name" on public.ft_plantings for update to authenticated
using(planter=(select auth.uid())) with check(planter=(select auth.uid()));

-- Public: whether a tree was planted by a community member, and when. No names.
create function public.ft_tree_planting(p_tree_id uuid) returns table(status text,planted_on date)
language sql stable security definer set search_path='' as $$
 select p.status,p.planted_on from public.ft_plantings p join public.ft_trees t on t.id=p.tree_id and not t.hidden
 where p.tree_id=p_tree_id and p.status<>'Not verified'
$$;
revoke all on function public.ft_tree_planting(uuid) from public;
grant execute on function public.ft_tree_planting(uuid) to anon,authenticated;

-- Acknowledge (issues the certificate) or decline a planting claim.
create function public.ft_review_planting(p_tree_id uuid,p_acknowledge boolean,p_note text default '') returns text
language plpgsql security definer set search_path='' as $$
declare p public.ft_plantings; council uuid; council_name text; cert text;
begin
 select * into p from public.ft_plantings where tree_id=p_tree_id for update;
 if not found then raise exception 'Planting claim not found'; end if;
 select t.authority_id,a.name into council,council_name from public.ft_trees t left join public.ft_authorities a on a.id=t.authority_id where t.id=p_tree_id;
 if not (ft_private.is_admin() or ft_private.is_member(council)) then raise exception 'Only the tree''s council or an administrator can verify plantings'; end if;
 if p.planter=auth.uid() and not ft_private.is_admin() then raise exception 'You cannot verify your own planting'; end if;
 if p.status='Acknowledged' then raise exception 'This planting is already acknowledged'; end if;
 if p_acknowledge then
  cert:='FMT-'||to_char(now() at time zone 'Asia/Kuala_Lumpur','YYYY')||'-'||lpad(nextval('public.ft_certificate_seq')::text,5,'0');
  update public.ft_plantings set status='Acknowledged',review_note=left(coalesce(p_note,''),300),reviewed_by=auth.uid(),reviewed_at=now(),
   acknowledged_by=coalesce(council_name,'FindMyTree administrators'),certificate_no=cert where tree_id=p_tree_id;
  return cert;
 end if;
 if length(trim(coalesce(p_note,'')))=0 then raise exception 'Tell the planter why it could not be verified'; end if;
 update public.ft_plantings set status='Not verified',review_note=left(p_note,300),reviewed_by=auth.uid(),reviewed_at=now() where tree_id=p_tree_id;
 return null;
end $$;
revoke all on function public.ft_review_planting(uuid,boolean,text) from public,anon;
grant execute on function public.ft_review_planting(uuid,boolean,text) to authenticated;

-- A planter (or an administrator) names or renames the tree.
create function public.ft_set_nickname(p_tree_id uuid,p_nickname text) returns uuid
language plpgsql security definer set search_path='' as $$
declare nick text:=nullif(trim(coalesce(p_nickname,'')),'');
begin
 if not (ft_private.is_admin() or exists(select 1 from public.ft_plantings where tree_id=p_tree_id and planter=auth.uid())) then
  raise exception 'Only the person who planted this tree can name it';
 end if;
 if length(coalesce(nick,''))>40 then raise exception 'Keep the nickname to 40 characters'; end if;
 update public.ft_trees set data=case when nick is null then data-'nickname' else data||jsonb_build_object('nickname',nick) end where id=p_tree_id;
 if not found then raise exception 'Tree not found'; end if;
 return p_tree_id;
end $$;
revoke all on function public.ft_set_nickname(uuid,text) from public,anon;
grant execute on function public.ft_set_nickname(uuid,text) to authenticated;

-- Offline uploads: a tree registered with "I planted this tree" carries its
-- claim; both are saved together (and a retry never duplicates either).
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
   insert into public.ft_plantings(tree_id,planter_name,planted_on)
   values(p_id,p_data->>'planter_name',coalesce(nullif(p_data->>'planted_on','')::date,(p_recorded_at at time zone 'Asia/Kuala_Lumpur')::date))
   on conflict(tree_id) do nothing;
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

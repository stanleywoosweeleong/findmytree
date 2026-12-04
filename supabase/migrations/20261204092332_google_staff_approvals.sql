create table public.ft_admins(user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.ft_admins enable row level security;
revoke all on public.ft_admins from anon,authenticated;
grant select on public.ft_admins to authenticated;
grant all on public.ft_admins to service_role;
create policy "Read own administrator flag" on public.ft_admins for select to authenticated using(user_id=(select auth.uid()));

create table public.ft_access_requests (
 user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 email text not null default (auth.jwt()->>'email'),
 requested_authority text not null check(length(requested_authority) between 1 and 200),
 status text not null default 'Pending' check(status in ('Pending','Approved','Rejected')),
 created timestamptz not null default now(),
 reviewed_at timestamptz,
 reviewed_by uuid references auth.users(id)
);
create index ft_requests_reviewer on public.ft_access_requests(reviewed_by);
alter table public.ft_access_requests enable row level security;
revoke all on public.ft_access_requests from anon,authenticated;
grant select on public.ft_access_requests to authenticated;
grant insert(requested_authority) on public.ft_access_requests to authenticated;
grant update(status,reviewed_at,reviewed_by) on public.ft_access_requests to authenticated;
grant all on public.ft_access_requests to service_role;
create policy "Read own or administer requests" on public.ft_access_requests for select to authenticated
using(user_id=(select auth.uid()) or exists(select 1 from public.ft_admins where user_id=(select auth.uid())));
create policy "Request access after Google sign-in" on public.ft_access_requests for insert to authenticated
with check(user_id=(select auth.uid()) and status='Pending' and email=(select auth.jwt()->>'email') and (select auth.jwt()->'app_metadata'->>'provider')='google');
create policy "Administrator reviews" on public.ft_access_requests for update to authenticated
using(exists(select 1 from public.ft_admins where user_id=(select auth.uid())))
with check(exists(select 1 from public.ft_admins where user_id=(select auth.uid())) and reviewed_by=(select auth.uid()));

create policy "Administrator reads memberships" on public.ft_memberships for select to authenticated using(exists(select 1 from public.ft_admins where user_id=(select auth.uid())));
grant insert,delete on public.ft_memberships to authenticated;
create policy "Administrator grants membership" on public.ft_memberships for insert to authenticated with check(exists(select 1 from public.ft_admins where user_id=(select auth.uid())));
create policy "Administrator revokes membership" on public.ft_memberships for delete to authenticated using(exists(select 1 from public.ft_admins where user_id=(select auth.uid())));
grant insert(name,state) on public.ft_authorities to authenticated;
create policy "Administrator creates authorities" on public.ft_authorities for insert to authenticated with check(exists(select 1 from public.ft_admins where user_id=(select auth.uid())));

create function public.ft_review_access(p_user_id uuid,p_approve boolean,p_authority_id uuid default null)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.ft_admins where user_id=auth.uid()) then raise exception 'Administrator access required'; end if;
 perform 1 from public.ft_access_requests where user_id=p_user_id for update;
 if not found then raise exception 'Request not found'; end if;
 if p_approve then
   if p_authority_id is null then raise exception 'Select an authority'; end if;
   insert into public.ft_memberships(user_id,authority_id) values(p_user_id,p_authority_id) on conflict do nothing;
 else
   delete from public.ft_memberships where user_id=p_user_id;
 end if;
 update public.ft_access_requests set status=case when p_approve then 'Approved' else 'Rejected' end,reviewed_at=now(),reviewed_by=auth.uid() where user_id=p_user_id;
end $$;
revoke all on function public.ft_review_access(uuid,boolean,uuid) from public,anon;
grant execute on function public.ft_review_access(uuid,boolean,uuid) to authenticated;

-- Only a project administrator can configure bootstrap addresses. No client grants.
create table ft_private.admin_bootstrap(email text primary key);
alter table ft_private.admin_bootstrap enable row level security;
revoke all on ft_private.admin_bootstrap from public,anon,authenticated;
-- Auth-owned trigger: not a callable RPC; may run with no end-user JWT.
create function ft_private.bootstrap_admin() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null and auth.uid()<>new.id then return new; end if;
 if new.email_confirmed_at is not null and new.raw_app_meta_data->>'provider'='google'
    and exists(select 1 from ft_private.admin_bootstrap where email=lower(new.email)) then
   insert into public.ft_admins(user_id) values(new.id) on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function ft_private.bootstrap_admin() from public,anon,authenticated;
create trigger ft_bootstrap_admin after insert or update of email_confirmed_at,raw_app_meta_data on auth.users for each row execute function ft_private.bootstrap_admin();

-- Phone notifications (Web Push) for three events:
--   1. a new report with no council yet      -> all administrators
--   2. a report reaching a council            -> that council's staff
--      (assigned by an administrator, or sent from a council's registered tree)
--   3. new feedback                           -> all administrators
--
-- Each person turns notifications on in Settings, once per device; that saves a
-- push subscription here. The database decides who gets what and puts one row
-- per person in an outbox, then pokes the "push-notify" Edge Function (pg_net),
-- which encrypts and sends them. The person who caused the event is not told.
-- Calling the function only empties the outbox, so it needs no secret; the
-- signing key (VAPID) is created by the function and kept in ft_private.settings.

do $$ begin create extension if not exists pg_net;
exception when others then raise notice 'pg_net not available: notifications are queued but not sent'; end $$;

create table ft_private.push_subscriptions(
 endpoint text primary key check(endpoint like 'https://%' and length(endpoint)<=1000),
 user_id uuid not null references auth.users(id) on delete cascade,
 p256dh text not null check(length(p256dh) between 40 and 200),
 auth text not null check(length(auth) between 10 and 100),
 created timestamptz not null default now()
);
create index push_subscriptions_user on ft_private.push_subscriptions(user_id);
revoke all on ft_private.push_subscriptions from public,anon,authenticated;

create table ft_private.push_outbox(
 id bigserial primary key,
 user_id uuid not null,
 payload jsonb not null,
 created timestamptz not null default now()
);
revoke all on ft_private.push_outbox from public,anon,authenticated;

-- Only council staff and administrators receive alerts, so only they subscribe.
create function public.ft_push_subscribe(p_endpoint text,p_p256dh text,p_auth text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in to turn on notifications.' using errcode='insufficient_privilege'; end if;
 if not ft_private.is_admin() and not exists(select 1 from public.ft_memberships where user_id=auth.uid()) then
  raise exception 'Notifications are for council staff and administrators.' using errcode='insufficient_privilege'; end if;
 insert into ft_private.push_subscriptions(endpoint,user_id,p256dh,auth) values(p_endpoint,auth.uid(),p_p256dh,p_auth)
 on conflict(endpoint) do update set user_id=excluded.user_id,p256dh=excluded.p256dh,auth=excluded.auth,created=now();
end $$;
create function public.ft_push_unsubscribe(p_endpoint text) returns void
language sql security definer set search_path='' as $$
 delete from ft_private.push_subscriptions where endpoint=p_endpoint and user_id=auth.uid()
$$;
revoke all on function public.ft_push_subscribe(text,text,text) from public,anon;
revoke all on function public.ft_push_unsubscribe(text) from public,anon;
grant execute on function public.ft_push_subscribe(text,text,text) to authenticated;
grant execute on function public.ft_push_unsubscribe(text) to authenticated;

-- Queue a message for some people (never the person acting), then poke the sender.
create function ft_private.push_queue(p_users uuid[],p_payload jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare url text:=ft_private.setting('push_function_url'); n integer;
begin
 insert into ft_private.push_outbox(user_id,payload)
 select distinct u,p_payload from unnest(p_users) u
 where u is distinct from auth.uid() and exists(select 1 from ft_private.push_subscriptions s where s.user_id=u);
 get diagnostics n=row_count;
 if n>0 and coalesce(url,'')<>'' then
  begin execute 'select net.http_post(url:=$1,body:=''{}''::jsonb,headers:=''{"content-type":"application/json"}''::jsonb)' using url;
  exception when others then null; end; -- never block a report because a notification failed
 end if;
end $$;
revoke all on function ft_private.push_queue(uuid[],jsonb) from public,anon,authenticated;

create function ft_private.push_on_report() returns trigger
language plpgsql security definer set search_path='' as $$
declare what text:=coalesce(nullif(new.data->>'problem',''),'Tree concern');
 place text:=concat_ws(', ',nullif(new.data->>'road',''),nullif(new.data->>'district',''));
 council text;
begin
 if new.authority_id is null then
  if tg_op='INSERT' then
   perform ft_private.push_queue(array(select user_id from public.ft_admins),
    jsonb_build_object('title','New report: '||what,'body',coalesce(nullif(place,''),'Location on the map'),'url','./?report='||new.id,'tag','report-'||new.id));
  end if;
 elsif tg_op='INSERT' or new.authority_id is distinct from old.authority_id then
  select name into council from public.ft_authorities where id=new.authority_id;
  perform ft_private.push_queue(array(select user_id from public.ft_memberships where authority_id=new.authority_id),
   jsonb_build_object('title','Report for '||coalesce(council,'your council')||': '||what,'body',coalesce(nullif(place,''),'Location on the map'),'url','./?report='||new.id,'tag','report-'||new.id));
 end if;
 return null;
end $$;
revoke all on function ft_private.push_on_report() from public,anon,authenticated;
create trigger ft_reports_push after insert or update of authority_id on public.ft_reports
for each row execute function ft_private.push_on_report();

create function ft_private.push_on_feedback() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform ft_private.push_queue(array(select user_id from public.ft_admins),
  jsonb_build_object('title','New feedback','body',left(regexp_replace(new.message,'\s+',' ','g'),140),'url','./?feedback=1','tag','feedback'));
 return null;
end $$;
revoke all on function ft_private.push_on_feedback() from public,anon,authenticated;
create trigger ft_feedback_push after insert on public.ft_feedback
for each row execute function ft_private.push_on_feedback();

-- For the Edge Function (service key only): take queued messages with their
-- subscriptions, forget expired subscriptions, and keep the signing key.
create function public.ft_push_take() returns table(endpoint text,p256dh text,auth text,payload jsonb)
language plpgsql security definer set search_path='' as $$
begin
 if not ft_private.verified_submission() then raise exception 'Service only' using errcode='insufficient_privilege'; end if;
 delete from ft_private.push_outbox where created<now()-interval '1 day';
 return query
  with taken as (delete from ft_private.push_outbox o where o.id in (select id from ft_private.push_outbox order by id limit 200) returning o.user_id,o.payload)
  select s.endpoint,s.p256dh,s.auth,t.payload from taken t join ft_private.push_subscriptions s on s.user_id=t.user_id;
end $$;
create function public.ft_push_forget(p_endpoints text[]) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not ft_private.verified_submission() then raise exception 'Service only' using errcode='insufficient_privilege'; end if;
 delete from ft_private.push_subscriptions where endpoint=any(p_endpoints);
end $$;
create function public.ft_push_keys(p_public text default null,p_private text default null) returns table(public_key text,private_key text)
language plpgsql security definer set search_path='' as $$
begin
 if not ft_private.verified_submission() then raise exception 'Service only' using errcode='insufficient_privilege'; end if;
 if p_public is not null and p_private is not null then
  insert into ft_private.settings values('vapid_public',p_public),('vapid_private',p_private) on conflict(key) do nothing;
 end if;
 return query select ft_private.setting('vapid_public'),ft_private.setting('vapid_private');
end $$;
revoke all on function public.ft_push_take() from public,anon,authenticated;
revoke all on function public.ft_push_forget(text[]) from public,anon,authenticated;
revoke all on function public.ft_push_keys(text,text) from public,anon,authenticated;
grant execute on function public.ft_push_take() to service_role;
grant execute on function public.ft_push_forget(text[]) to service_role;
grant execute on function public.ft_push_keys(text,text) to service_role;

-- Phone notifications: reliable delivery and tighter checks.
--
-- 1. One outbox row per device, kept until the push service accepts it. The
--    sender marks rows done (ft_push_done); a row it could not deliver (push
--    service busy, function stopped) is taken again after two minutes, up to six
--    tries within a day. A pg_cron job pokes the sender every minute while
--    anything is waiting, so retries do not depend on the next report.
-- 2. Only real browser push services are accepted as endpoints, and a device
--    registered by one account cannot be moved to another unless it is the same
--    browser (same keys).
-- 3. Only the database can make the sender work: the poke carries a secret kept
--    in ft_private.settings (the sender reads it with its keys).
-- 4. Every feedback message gets its own notification (tag per message).

delete from ft_private.push_outbox; -- short-lived rows; the new layout is per device
alter table ft_private.push_outbox
 add column endpoint text not null references ft_private.push_subscriptions(endpoint) on delete cascade,
 add column attempts integer not null default 0,
 add column taken_at timestamptz;
create index push_outbox_endpoint on ft_private.push_outbox(endpoint);

insert into ft_private.settings values('push_poke_secret',replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-',''))
on conflict(key) do nothing;

create function ft_private.push_endpoint_ok(p_endpoint text) returns boolean
language sql immutable set search_path='' as $$
 select coalesce(length(p_endpoint)<=1000 and p_endpoint ~ '^https://(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/',false)
$$;
revoke all on function ft_private.push_endpoint_ok(text) from public,anon,authenticated;

create or replace function public.ft_push_subscribe(p_endpoint text,p_p256dh text,p_auth text,p_lang text default 'en') returns void
language plpgsql security definer set search_path='' as $$
declare l text:=case when p_lang in ('en','ms','zh','ta') then p_lang else 'en' end; n integer;
begin
 if auth.uid() is null then raise exception 'Sign in to turn on notifications.' using errcode='insufficient_privilege'; end if;
 if not ft_private.is_admin() and not exists(select 1 from public.ft_memberships where user_id=auth.uid()) then
  raise exception 'Notifications are for council staff and administrators.' using errcode='insufficient_privilege'; end if;
 if not ft_private.push_endpoint_ok(p_endpoint) then
  raise exception 'This browser''s notification service is not supported.' using errcode='check_violation'; end if;
 insert into ft_private.push_subscriptions as s(endpoint,user_id,p256dh,auth,lang) values(p_endpoint,auth.uid(),p_p256dh,p_auth,l)
 on conflict(endpoint) do update set user_id=excluded.user_id,p256dh=excluded.p256dh,auth=excluded.auth,lang=excluded.lang,created=now()
 where s.user_id=auth.uid() or (s.p256dh=excluded.p256dh and s.auth=excluded.auth);
 get diagnostics n=row_count;
 if n=0 then raise exception 'This device is registered for notifications by another account. Sign out there first.' using errcode='insufficient_privilege'; end if;
 -- The same browser now belongs to this account: drop alerts still waiting for the previous one.
 delete from ft_private.push_outbox where endpoint=p_endpoint and user_id<>auth.uid();
end $$;

-- Ask the sender to work (pg_net), with the secret only the database knows.
create function ft_private.push_poke() returns void
language plpgsql security definer set search_path='' as $$
declare url text:=ft_private.setting('push_function_url'); secret text:=ft_private.setting('push_poke_secret');
begin
 if coalesce(url,'')='' then return; end if;
 begin execute 'select net.http_post(url:=$1,body:=''{}''::jsonb,headers:=jsonb_build_object(''content-type'',''application/json'',''x-ft-poke'',$2))' using url,coalesce(secret,'');
 exception when others then null; end; -- never block a report because a notification failed
end $$;
revoke all on function ft_private.push_poke() from public,anon,authenticated;

create or replace function ft_private.push_queue(p_users uuid[],p_payload jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 insert into ft_private.push_outbox(user_id,endpoint,payload)
 select s.user_id,s.endpoint,p_payload from ft_private.push_subscriptions s
 where s.user_id=any(p_users) and s.user_id is distinct from auth.uid();
 get diagnostics n=row_count;
 if n>0 then perform ft_private.push_poke(); end if;
end $$;

-- Every minute (pg_cron): poke the sender if something is waiting or due again.
create function ft_private.push_retry() returns void
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from ft_private.push_outbox where taken_at is null or taken_at<now()-interval '2 minutes') then perform ft_private.push_poke(); end if;
end $$;
revoke all on function ft_private.push_retry() from public,anon,authenticated;
do $$ begin
 create extension if not exists pg_cron;
 perform cron.schedule('findmytree-push-retry','* * * * *','select ft_private.push_retry()');
exception when others then raise notice 'pg_cron not available: failed alerts wait for the next one'; end $$;

create or replace function ft_private.push_on_feedback() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform ft_private.push_queue(array(select user_id from public.ft_admins),
  jsonb_build_object('kind','feedback','title','New feedback','body',left(regexp_replace(new.message,'\s+',' ','g'),140),'url','./?feedback=1','tag','feedback-'||new.id));
 return null;
end $$;

-- The sender takes up to 200 deliveries; they stay until marked done.
drop function public.ft_push_take();
create function public.ft_push_take() returns table(id bigint,endpoint text,p256dh text,auth text,payload jsonb,lang text)
language plpgsql security definer set search_path='' as $$
begin
 if not ft_private.verified_submission() then raise exception 'Service only' using errcode='insufficient_privilege'; end if;
 delete from ft_private.push_outbox o where o.created<now()-interval '1 day' or o.attempts>=6;
 return query
  with picked as (select o.id from ft_private.push_outbox o where o.taken_at is null or o.taken_at<now()-interval '2 minutes' order by o.id limit 200 for update skip locked),
  taken as (update ft_private.push_outbox o set taken_at=now(),attempts=o.attempts+1 from picked where o.id=picked.id returning o.id,o.endpoint,o.payload)
  select t.id,s.endpoint,s.p256dh,s.auth,t.payload,s.lang from taken t join ft_private.push_subscriptions s on s.endpoint=t.endpoint;
end $$;
create function public.ft_push_done(p_ids bigint[]) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not ft_private.verified_submission() then raise exception 'Service only' using errcode='insufficient_privilege'; end if;
 delete from ft_private.push_outbox where id=any(p_ids);
end $$;

-- The sender's keys, and the secret that the database's poke carries.
drop function public.ft_push_keys(text,text);
create function public.ft_push_keys(p_public text default null,p_private text default null) returns table(public_key text,private_key text,poke_secret text)
language plpgsql security definer set search_path='' as $$
begin
 if not ft_private.verified_submission() then raise exception 'Service only' using errcode='insufficient_privilege'; end if;
 if p_public is not null and p_private is not null then
  insert into ft_private.settings values('vapid_public',p_public),('vapid_private',p_private) on conflict(key) do nothing;
 end if;
 return query select ft_private.setting('vapid_public'),ft_private.setting('vapid_private'),ft_private.setting('push_poke_secret');
end $$;

revoke all on function public.ft_push_take() from public,anon,authenticated;
revoke all on function public.ft_push_done(bigint[]) from public,anon,authenticated;
revoke all on function public.ft_push_keys(text,text) from public,anon,authenticated;
grant execute on function public.ft_push_take() to service_role;
grant execute on function public.ft_push_done(bigint[]) to service_role;
grant execute on function public.ft_push_keys(text,text) to service_role;

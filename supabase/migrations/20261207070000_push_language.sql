-- Phone notifications in each person's language.
-- A subscription remembers the app language of that phone (English, Malay,
-- Chinese or Tamil). Queued messages keep their English title and body, and
-- also carry what happened (kind, problem, council, place), so the sending
-- function can write the alert in the phone's language.

alter table ft_private.push_subscriptions
 add column lang text not null default 'en' check (lang in ('en','ms','zh','ta'));

-- Same checks as before; the language is optional, so older copies of the app keep working.
drop function public.ft_push_subscribe(text,text,text);
create function public.ft_push_subscribe(p_endpoint text,p_p256dh text,p_auth text,p_lang text default 'en') returns void
language plpgsql security definer set search_path='' as $$
declare l text:=case when p_lang in ('en','ms','zh','ta') then p_lang else 'en' end;
begin
 if auth.uid() is null then raise exception 'Sign in to turn on notifications.' using errcode='insufficient_privilege'; end if;
 if not ft_private.is_admin() and not exists(select 1 from public.ft_memberships where user_id=auth.uid()) then
  raise exception 'Notifications are for council staff and administrators.' using errcode='insufficient_privilege'; end if;
 insert into ft_private.push_subscriptions(endpoint,user_id,p256dh,auth,lang) values(p_endpoint,auth.uid(),p_p256dh,p_auth,l)
 on conflict(endpoint) do update set user_id=excluded.user_id,p256dh=excluded.p256dh,auth=excluded.auth,lang=excluded.lang,created=now();
end $$;
revoke all on function public.ft_push_subscribe(text,text,text,text) from public,anon;
grant execute on function public.ft_push_subscribe(text,text,text,text) to authenticated;

create or replace function ft_private.push_on_report() returns trigger
language plpgsql security definer set search_path='' as $$
declare what text:=coalesce(nullif(new.data->>'problem',''),'Tree concern');
 place text:=concat_ws(', ',nullif(new.data->>'road',''),nullif(new.data->>'district',''));
 council text;
begin
 if new.authority_id is null then
  if tg_op='INSERT' then
   perform ft_private.push_queue(array(select user_id from public.ft_admins),
    jsonb_build_object('kind','report-new','problem',what,'place',place,
     'title','New report: '||what,'body',coalesce(nullif(place,''),'Location on the map'),'url','./?report='||new.id,'tag','report-'||new.id));
  end if;
 elsif tg_op='INSERT' or new.authority_id is distinct from old.authority_id then
  select name into council from public.ft_authorities where id=new.authority_id;
  perform ft_private.push_queue(array(select user_id from public.ft_memberships where authority_id=new.authority_id),
   jsonb_build_object('kind','report-council','problem',what,'place',place,'council',council,
    'title','Report for '||coalesce(council,'your council')||': '||what,'body',coalesce(nullif(place,''),'Location on the map'),'url','./?report='||new.id,'tag','report-'||new.id));
 end if;
 return null;
end $$;

create or replace function ft_private.push_on_feedback() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform ft_private.push_queue(array(select user_id from public.ft_admins),
  jsonb_build_object('kind','feedback','title','New feedback','body',left(regexp_replace(new.message,'\s+',' ','g'),140),'url','./?feedback=1','tag','feedback'));
 return null;
end $$;

-- The sender now also learns each phone's language.
drop function public.ft_push_take();
create function public.ft_push_take() returns table(endpoint text,p256dh text,auth text,payload jsonb,lang text)
language plpgsql security definer set search_path='' as $$
begin
 if not ft_private.verified_submission() then raise exception 'Service only' using errcode='insufficient_privilege'; end if;
 delete from ft_private.push_outbox where created<now()-interval '1 day';
 return query
  with taken as (delete from ft_private.push_outbox o where o.id in (select id from ft_private.push_outbox order by id limit 200) returning o.user_id,o.payload)
  select s.endpoint,s.p256dh,s.auth,t.payload,s.lang from taken t join ft_private.push_subscriptions s on s.user_id=t.user_id;
end $$;
revoke all on function public.ft_push_take() from public,anon,authenticated;
grant execute on function public.ft_push_take() to service_role;

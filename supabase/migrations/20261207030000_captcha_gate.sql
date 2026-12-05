-- CAPTCHA for anonymous reports and feedback (Cloudflare Turnstile).
--
-- Visitors who are not signed in send reports and feedback through the
-- "public-submit" Edge Function. It checks the Turnstile token, then writes the
-- record with the service key Supabase gives every Edge Function, passing a
-- one-way fingerprint of the sender's address (x-ft-source) so the hourly limit
-- still counts each sender separately. The function uses the key only to call
-- ft_public_submit, which writes one report or feedback message, with the same
-- checks and hourly limits as everyone else. Signed-in people keep the direct
-- path: they are already limited per Google account.
--
-- The gate is switched by ft_private.settings 'require_captcha':
--   'off' (default) - anonymous inserts are accepted as before;
--   'on'            - anonymous inserts are refused, so they can only come
--                     through the Edge Function.
-- No shared secret is needed: only the service key (never in the app) can
-- write as service_role.

create table ft_private.settings(key text primary key, value text not null);
revoke all on ft_private.settings from public,anon,authenticated;
insert into ft_private.settings values('require_captcha','off') on conflict do nothing;

create function ft_private.setting(p_key text) returns text
language sql stable security definer set search_path='' as $$
 select value from ft_private.settings where key=p_key
$$;
revoke all on function ft_private.setting(text) from public,anon,authenticated;

-- True when the Edge Function (service key) is writing.
create function ft_private.verified_submission() returns boolean
language plpgsql stable security definer set search_path='' as $$
declare c json;
begin
 begin c:=nullif(current_setting('request.jwt.claims',true),'')::json; exception when others then return false; end;
 return coalesce(c->>'role','')='service_role';
end $$;
revoke all on function ft_private.verified_submission() from public,anon,authenticated;

-- May this request add a public report or feedback directly?
-- (The Edge Function writes as service_role, which these policies do not limit.)
create function ft_private.public_submission_allowed() returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null
  or coalesce(ft_private.setting('require_captcha'),'off')<>'on'
$$;
revoke all on function ft_private.public_submission_allowed() from public;
grant execute on function ft_private.public_submission_allowed() to anon,authenticated;

drop policy "Submit public concern" on public.ft_reports;
create policy "Submit public concern" on public.ft_reports for insert to anon,authenticated
with check(status='New' and (select ft_private.public_submission_allowed()));
drop policy "Send feedback" on public.ft_feedback;
create policy "Send feedback" on public.ft_feedback for insert to anon,authenticated
with check(created_by is not distinct from (select auth.uid()) and (select ft_private.public_submission_allowed()));

-- The hourly limits count Edge Function submissions per original sender: the
-- function passes a fingerprint of the sender's address, trusted only from it.
create or replace function ft_private.submission_source() returns text
language plpgsql stable security definer set search_path='' as $$
declare h json; ip text;
begin
 if auth.uid() is not null then return 'user:'||auth.uid(); end if;
 begin h:=nullif(current_setting('request.headers',true),'')::json; exception when others then h:=null; end;
 if ft_private.verified_submission() and coalesce(h->>'x-ft-source','')<>'' then return 'ip:'||left(h->>'x-ft-source',64); end if;
 ip:=coalesce(h->>'cf-connecting-ip',h->>'x-real-ip',split_part(coalesce(h->>'x-forwarded-for',''),',',1));
 ip:=nullif(trim(ip),'');
 if ip is null then return null; end if;
 return 'ip:'||md5('findmytree:'||ip);
end $$;

-- The Edge Function's only way in: a public report (same path as the offline
-- queue) or a feedback message. Only the service key may call it.
create function public.ft_public_submit(p_kind text,p_id uuid,p_data jsonb,p_recorded_at timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare fid uuid;
begin
 if not ft_private.verified_submission() then raise exception 'Only the FindMyTree submission service may call this.' using errcode='insufficient_privilege'; end if;
 if p_kind='report' then
  return public.ft_sync_record(p_id,'reports',p_data,p_recorded_at);
 elsif p_kind='feedback' then
  insert into public.ft_feedback(message,contact,page,created_by)
  values(p_data->>'message',coalesce(p_data->>'contact',''),coalesce(p_data->>'page',''),null) returning id into fid;
  return fid;
 end if;
 raise exception 'Unsupported submission type';
end $$;
revoke all on function public.ft_public_submit(text,uuid,jsonb,timestamptz) from public,anon,authenticated;
grant execute on function public.ft_public_submit(text,uuid,jsonb,timestamptz) to service_role;

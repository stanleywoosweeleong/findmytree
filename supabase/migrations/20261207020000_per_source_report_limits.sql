-- Public reports and feedback are limited per source, not for everyone at once.
-- Before: 300 reports and 100 feedback messages an hour in total, so one script
-- could use up the allowance and block every genuine report for an hour.
-- Now: each source (a signed-in account, or else a connection address) may send
-- 30 reports and 10 feedback messages an hour. A much higher overall cap stays
-- as a backstop that protects the database.
-- Addresses are kept only as a one-way fingerprint and deleted after a day.
-- Mobile networks can share one address between many phones; 30 an hour leaves
-- room for that during the pilot. Administrators are not limited, and re-sending
-- a record that already exists (an offline retry) is never blocked.

create table ft_private.submission_log(
 source text not null, -- 'user:<id>', 'ip:<fingerprint>' or 'unknown'
 kind text not null,
 created timestamptz not null default now()
);
create index submission_log_lookup on ft_private.submission_log(kind,source,created);
create index submission_log_created on ft_private.submission_log(created);
revoke all on ft_private.submission_log from public,anon,authenticated;

-- Who is sending: the signed-in account, else a fingerprint of the connection
-- address set by the API gateway (Cloudflare's header first, as clients cannot set it).
-- null when no address is known: then only the overall backstop applies, so
-- senders without one never share a single small allowance.
create function ft_private.submission_source() returns text
language plpgsql stable security definer set search_path='' as $$
declare h json; ip text;
begin
 if auth.uid() is not null then return 'user:'||auth.uid(); end if;
 begin h:=nullif(current_setting('request.headers',true),'')::json; exception when others then h:=null; end;
 ip:=coalesce(h->>'cf-connecting-ip',h->>'x-real-ip',split_part(coalesce(h->>'x-forwarded-for',''),',',1));
 ip:=nullif(trim(ip),'');
 if ip is null then return null; end if;
 return 'ip:'||md5('findmytree:'||ip);
end $$;
revoke all on function ft_private.submission_source() from public,anon,authenticated;

-- Arguments: per-source limit an hour, overall backstop an hour.
create function ft_private.source_limit() returns trigger
language plpgsql security definer set search_path='' as $$
declare seen boolean; src text; n integer;
begin
 if ft_private.is_admin() then return new; end if;
 execute format('select exists(select 1 from public.%I where id=$1)',tg_table_name) into seen using new.id;
 if seen then return new; end if;
 src:=ft_private.submission_source();
 select count(*) into n from ft_private.submission_log where kind=tg_table_name and source=src and created>now()-interval '1 hour';
 if src is not null and n>=tg_argv[0]::integer then raise exception 'Too many submissions in the last hour. Please wait a while and try again.'; end if;
 select count(*) into n from ft_private.submission_log where kind=tg_table_name and created>now()-interval '1 hour';
 if n>=tg_argv[1]::integer then raise exception 'Too many submissions in the last hour. Please wait a while and try again.'; end if;
 insert into ft_private.submission_log(source,kind) values(coalesce(src,'unknown'),tg_table_name);
 -- Keep the log small: fingerprints older than a day are removed now and then.
 if random()<0.02 then delete from ft_private.submission_log where created<now()-interval '1 day'; end if;
 return new;
end $$;
revoke all on function ft_private.source_limit() from public,anon,authenticated;

drop trigger ft_reports_hourly_limit on public.ft_reports;
drop trigger ft_feedback_hourly_limit on public.ft_feedback;
create trigger ft_reports_hourly_limit before insert on public.ft_reports for each row execute function ft_private.source_limit('30','3000');
create trigger ft_feedback_hourly_limit before insert on public.ft_feedback for each row execute function ft_private.source_limit('10','1000');

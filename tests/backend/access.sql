\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('10000000-0000-0000-0000-000000000001'),('10000000-0000-0000-0000-000000000002');
insert into public.ft_authorities(id,name) values ('20000000-0000-0000-0000-000000000001','Test Council A'),('20000000-0000-0000-0000-000000000002','Test Council B');
insert into public.ft_memberships values ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001'),('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002');
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000001';
insert into public.ft_trees(authority_id,lat,lng,condition,data) values ('20000000-0000-0000-0000-000000000001',3,101,'Healthy','{"road":"A","landmark":"Gate","district":"A","town":"A"}') returning id as tree_id \gset
select public.ft_record_inspection(:'tree_id','Monitor','Follow up','');
do $$ begin
 if (select condition from public.ft_trees limit 1)<>'Monitor' then raise exception 'Condition not updated'; end if;
 if (select count(*) from public.ft_inspections)<>1 then raise exception 'Inspection missing'; end if;
 begin
 insert into public.ft_trees(authority_id,lat,lng,condition,data) values ('20000000-0000-0000-0000-000000000002',3,101,'Healthy','{"road":"A","landmark":"Gate","district":"A","town":"A"}');
 raise exception 'Cross-authority creation was allowed';
 exception when insufficient_privilege then null; end;
 begin
 insert into public.ft_memberships values ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002');
 raise exception 'Self escalation was allowed';
 exception when insufficient_privilege then null; end;
end $$;
set local role anon;
insert into public.ft_reports(id,authority_id,tree_id,lat,lng,data) values ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',:'tree_id',3,101,'{"road":"A","landmark":"Gate","problem":"Branch","description":"Broken"}');
do $$ begin
 begin perform * from public.ft_reports; raise exception 'Public read was allowed'; exception when insufficient_privilege then null; end;
 begin update public.ft_reports set status='Resolved'; raise exception 'Public triage allowed'; exception when insufficient_privilege then null; end;
end $$;
set local role authenticated;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000002';
do $$ begin
 if (select count(*) from public.ft_reports)<>0 then raise exception 'Other council reports visible'; end if;
 if (select count(*) from public.ft_inspections)<>0 then raise exception 'Other council notes visible'; end if;
 update public.ft_reports set status='Resolved';
 if found then raise exception 'Cross council update allowed'; end if;
end $$;
set local request.jwt.claim.sub='10000000-0000-0000-0000-000000000001';
update public.ft_reports set status='Investigating' where id='30000000-0000-0000-0000-000000000001';
do $$ begin
 if (select status from public.ft_reports limit 1)<>'Investigating' then raise exception 'Triage failed'; end if;
end $$;
rollback;
-- Google identity alone grants no staff access; approval must be explicit.
begin;
insert into ft_private.admin_bootstrap values ('owner@example.test');
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
 ('40000000-0000-0000-0000-000000000001','owner@example.test',now(),'{"provider":"google"}'),
 ('40000000-0000-0000-0000-000000000002','applicant@example.test',now(),'{"provider":"google"}');
insert into public.ft_authorities(id,name) values ('50000000-0000-0000-0000-000000000001','Approval test council');
set local role authenticated;
set local request.jwt.claim.sub='40000000-0000-0000-0000-000000000002';
set local request.jwt.claims='{"email":"applicant@example.test","app_metadata":{"provider":"google"}}';
insert into public.ft_access_requests(requested_authority) values ('Approval test council');
do $$ begin
 if (select count(*) from public.ft_memberships)<>0 then raise exception 'Applicant has unapproved access'; end if;
 begin perform public.ft_review_access('40000000-0000-0000-0000-000000000002',true,'50000000-0000-0000-0000-000000000001'); raise exception 'Self approval allowed'; exception when raise_exception then if sqlerrm<>'Administrator access required' then raise; end if; end;
end $$;
set local request.jwt.claim.sub='40000000-0000-0000-0000-000000000001';
select public.ft_review_access('40000000-0000-0000-0000-000000000002',true,'50000000-0000-0000-0000-000000000001');
set local request.jwt.claim.sub='40000000-0000-0000-0000-000000000002';
do $$ begin
 if (select count(*) from public.ft_memberships)<>1 then raise exception 'Approval did not grant membership'; end if;
 if (select status from public.ft_access_requests)<>'Approved' then raise exception 'Approval status missing'; end if;
end $$;
set local request.jwt.claim.sub='40000000-0000-0000-0000-000000000001';
select public.ft_review_access('40000000-0000-0000-0000-000000000002',false,null);
set local request.jwt.claim.sub='40000000-0000-0000-0000-000000000002';
do $$ begin if (select count(*) from public.ft_memberships)<>0 then raise exception 'Revocation failed'; end if; end $$;
rollback;
begin;
insert into ft_private.admin_bootstrap values ('not-verified@example.test'),('wrong-provider@example.test');
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values
 ('60000000-0000-0000-0000-000000000001','not-verified@example.test',null,'{"provider":"google"}'),
 ('60000000-0000-0000-0000-000000000002','wrong-provider@example.test',now(),'{"provider":"email"}');
do $$ begin if exists(select 1 from public.ft_admins where user_id in ('60000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000002')) then raise exception 'Unverified administrator bootstrap allowed'; end if; end $$;
rollback;
-- Repeated uploads must create exactly one row and preserve newer conditions.
begin;
insert into auth.users(id) values ('80000000-0000-0000-0000-000000000001');
insert into public.ft_authorities(id,name) values ('80000000-0000-0000-0000-000000000002','Offline test council');
insert into public.ft_memberships values ('80000000-0000-0000-0000-000000000001','80000000-0000-0000-0000-000000000002');
set local role authenticated;
set local request.jwt.claim.sub='80000000-0000-0000-0000-000000000001';
select public.ft_sync_record('80000000-0000-0000-0000-000000000003','trees','{"authority_id":"80000000-0000-0000-0000-000000000002","lat":"3","lng":"101","condition":"Healthy","road":"A","landmark":"Gate","district":"A","town":"A"}',now()-interval '2 days');
select public.ft_sync_record('80000000-0000-0000-0000-000000000003','trees','{"authority_id":"80000000-0000-0000-0000-000000000002","lat":"3","lng":"101","condition":"Healthy","road":"A","landmark":"Gate","district":"A","town":"A"}',now()-interval '2 days');
select public.ft_sync_record('80000000-0000-0000-0000-000000000004','inspections','{"tree_id":"80000000-0000-0000-0000-000000000003","condition":"Needs attention","notes":"New observation"}',now());
select public.ft_sync_record('80000000-0000-0000-0000-000000000005','inspections','{"tree_id":"80000000-0000-0000-0000-000000000003","condition":"Healthy","notes":"Older offline observation"}',now()-interval '1 day');
select public.ft_sync_record('80000000-0000-0000-0000-000000000005','inspections','{"tree_id":"80000000-0000-0000-0000-000000000003","condition":"Healthy","notes":"Older offline observation"}',now()-interval '1 day');
do $$ begin
 if (select count(*) from public.ft_trees)<>1 then raise exception 'Duplicate tree'; end if;
 if (select count(*) from public.ft_inspections)<>2 then raise exception 'Duplicate inspection'; end if;
 if (select condition from public.ft_trees limit 1)<>'Needs attention' then raise exception 'Old observation overwrote newer condition'; end if;
end $$;
set local role anon;
select public.ft_sync_record('80000000-0000-0000-0000-000000000006','reports','{"authority_id":"80000000-0000-0000-0000-000000000002","lat":"3","lng":"101","road":"A","landmark":"Gate","problem":"Branch","description":"Broken"}',now());
select public.ft_sync_record('80000000-0000-0000-0000-000000000006','reports','{"authority_id":"80000000-0000-0000-0000-000000000002","lat":"3","lng":"101","road":"A","landmark":"Gate","problem":"Branch","description":"Broken"}',now());
reset role;
do $$ begin if (select count(*) from public.ft_reports)<>1 then raise exception 'Duplicate report'; end if; end $$;
rollback;
-- Public and registered reporters may report any district without council knowledge.
begin;
insert into auth.users(id) values ('91000000-0000-0000-0000-000000000001'),('91000000-0000-0000-0000-000000000002'),('91000000-0000-0000-0000-000000000003');
insert into public.ft_authorities(id,name) values ('92000000-0000-0000-0000-000000000001','District council A'),('92000000-0000-0000-0000-000000000002','District council B');
insert into public.ft_memberships values ('91000000-0000-0000-0000-000000000001','92000000-0000-0000-0000-000000000001'),('91000000-0000-0000-0000-000000000002','92000000-0000-0000-0000-000000000002');
insert into public.ft_admins values ('91000000-0000-0000-0000-000000000003');
set local role anon;
select public.ft_sync_record('93000000-0000-0000-0000-000000000001','reports','{"lat":"3","lng":"101","road":"Road","landmark":"Gate","problem":"Branch","description":"Broken","state":"Johor","district":"Johor Bahru"}',now());
set local role authenticated;
set local request.jwt.claim.sub='91000000-0000-0000-0000-000000000001';
select public.ft_sync_record('93000000-0000-0000-0000-000000000002','reports','{"lat":"3","lng":"101","road":"Road","landmark":"Gate","problem":"Branch","description":"Broken","state":"","district":""}',now());
do $$ begin
 if (select count(*) from public.ft_reports)<>0 then raise exception 'Staff can read unassigned reports'; end if;
 begin perform public.ft_assign_report('93000000-0000-0000-0000-000000000001','92000000-0000-0000-0000-000000000002'); raise exception 'Ordinary staff assigned a report'; exception when raise_exception then if sqlerrm<>'Administrator access required' then raise; end if; end;
end $$;
set local request.jwt.claim.sub='91000000-0000-0000-0000-000000000003';
do $$ begin if (select count(*) from public.ft_reports where authority_id is null)<>2 then raise exception 'District reports not in admin triage'; end if; end $$;
select public.ft_assign_report('93000000-0000-0000-0000-000000000001','92000000-0000-0000-0000-000000000002');
set local request.jwt.claim.sub='91000000-0000-0000-0000-000000000002';
do $$ begin if (select count(*) from public.ft_reports)<>1 then raise exception 'Assigned council cannot read report'; end if; end $$;
rollback;

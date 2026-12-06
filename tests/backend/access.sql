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
update public.ft_reports set status='Acknowledged' where id='30000000-0000-0000-0000-000000000001';
do $$ begin
 if (select status from public.ft_reports limit 1)<>'Acknowledged' then raise exception 'Triage failed'; end if;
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
-- Community mapping: any Google user maps and observes trees; councils are optional.
begin;
insert into auth.users(id) values ('a1000000-0000-0000-0000-000000000001'),('a1000000-0000-0000-0000-000000000002'),('a1000000-0000-0000-0000-000000000003'),('a1000000-0000-0000-0000-000000000004');
insert into public.ft_authorities(id,name) values ('a2000000-0000-0000-0000-000000000001','Community test council');
insert into public.ft_memberships values ('a1000000-0000-0000-0000-000000000002','a2000000-0000-0000-0000-000000000001');
insert into public.ft_admins values ('a1000000-0000-0000-0000-000000000003');
-- 1: contributor (Google, no council) maps a community tree, but cannot file it under a council.
set local role authenticated;
set local request.jwt.claim.sub='a1000000-0000-0000-0000-000000000001';
set local request.jwt.claims='{"app_metadata":{"provider":"google"}}';
select public.ft_sync_record('a3000000-0000-0000-0000-000000000001','trees','{"authority_id":"","lat":"3","lng":"101","condition":"Healthy","road":"R","landmark":"Not recorded","district":"D","town":"D"}',now()-interval '1 hour');
do $$ begin
 if (select authority_id from public.ft_trees where id='a3000000-0000-0000-0000-000000000001') is not null then raise exception 'Community tree got a council'; end if;
 begin insert into public.ft_trees(authority_id,lat,lng,condition,data) values ('a2000000-0000-0000-0000-000000000001',3,101,'Healthy','{"road":"A","landmark":"A","district":"A","town":"A"}'); raise exception 'Contributor filed a tree under a council'; exception when insufficient_privilege then null; end;
end $$;
select public.ft_sync_record('a3000000-0000-0000-0000-000000000002','inspections','{"tree_id":"a3000000-0000-0000-0000-000000000001","condition":"Needs attention","notes":"Community observation"}',now());
do $$ begin if (select condition from public.ft_trees where id='a3000000-0000-0000-0000-000000000001')<>'Needs attention' then raise exception 'Community observation did not update condition'; end if; end $$;
-- 2: a signed-in account that did not use Google cannot map.
set local request.jwt.claim.sub='a1000000-0000-0000-0000-000000000004';
set local request.jwt.claims='{"app_metadata":{"provider":"email"}}';
do $$ begin
 begin insert into public.ft_trees(lat,lng,condition,data) values (3,101,'Healthy','{"road":"A","landmark":"A","district":"A","town":"A"}'); raise exception 'Non-Google account mapped a tree'; exception when insufficient_privilege then null; end;
end $$;
-- 3: council staff register a council tree; a contributor cannot observe it, even by naming no council.
set local request.jwt.claim.sub='a1000000-0000-0000-0000-000000000002';
set local request.jwt.claims='{"app_metadata":{"provider":"google"}}';
insert into public.ft_trees(id,authority_id,lat,lng,condition,data) values ('a3000000-0000-0000-0000-000000000003','a2000000-0000-0000-0000-000000000001',3,101,'Healthy','{"road":"C","landmark":"C","district":"C","town":"C"}');
select public.ft_record_inspection('a3000000-0000-0000-0000-000000000003','Monitor','Council note','');
set local request.jwt.claim.sub='a1000000-0000-0000-0000-000000000001';
do $$ begin
 begin insert into public.ft_inspections(tree_id,authority_id,condition,notes) values ('a3000000-0000-0000-0000-000000000003',null,'Healthy','Spoof'); raise exception 'Contributor observed a council tree'; exception when insufficient_privilege then null; end;
 update public.ft_trees set condition='Healthy' where id='a3000000-0000-0000-0000-000000000003';
 if found then raise exception 'Contributor changed a council tree'; end if;
 if exists(select 1 from public.ft_inspections where tree_id='a3000000-0000-0000-0000-000000000003') then raise exception 'Council notes visible to contributor'; end if;
end $$;
-- 4: the public sees community trees and observations, and a privacy-safe report summary.
set local role anon;
set local request.jwt.claim.sub='';
set local request.jwt.claims='{}';
select public.ft_sync_record('a3000000-0000-0000-0000-000000000004','reports','{"tree_id":"a3000000-0000-0000-0000-000000000001","lat":"3","lng":"101","road":"R","landmark":"L","problem":"Leaning tree","description":"Private detail"}',now());
do $$ begin
 if (select count(*) from public.ft_trees)<>2 then raise exception 'Public cannot see trees'; end if;
 if (select count(*) from public.ft_inspections)<>1 then raise exception 'Public should see only community observations'; end if;
 if (select problem from public.ft_tree_reports('a3000000-0000-0000-0000-000000000001'))<>'Leaning tree' then raise exception 'Public report summary missing'; end if;
 if (select council from public.ft_tree_reports('a3000000-0000-0000-0000-000000000001')) is not null then raise exception 'Community report has a council'; end if;
 begin insert into public.ft_trees(lat,lng,condition,data) values (3,101,'Healthy','{"road":"A","landmark":"A","district":"A","town":"A"}'); raise exception 'Anonymous mapping allowed'; exception when insufficient_privilege then null; end;
end $$;
-- 5: reports about a community tree wait for administrators.
set local role authenticated;
set local request.jwt.claim.sub='a1000000-0000-0000-0000-000000000003';
do $$ begin if not exists(select 1 from public.ft_reports where id='a3000000-0000-0000-0000-000000000004' and authority_id is null) then raise exception 'Community report not in admin triage'; end if; end $$;
-- 6: only council members (or admins) can take over a community tree; it brings its history and reports.
set local request.jwt.claim.sub='a1000000-0000-0000-0000-000000000001';
do $$ begin begin perform public.ft_claim_tree('a3000000-0000-0000-0000-000000000001','a2000000-0000-0000-0000-000000000001'); raise exception 'Non-member claimed a tree'; exception when raise_exception then if sqlerrm<>'Council access required' then raise; end if; end; end $$;
set local request.jwt.claim.sub='a1000000-0000-0000-0000-000000000002';
select public.ft_claim_tree('a3000000-0000-0000-0000-000000000001','a2000000-0000-0000-0000-000000000001');
do $$ begin
 if (select authority_id from public.ft_trees where id='a3000000-0000-0000-0000-000000000001')<>'a2000000-0000-0000-0000-000000000001' then raise exception 'Claim failed'; end if;
 if (select count(*) from public.ft_inspections where tree_id='a3000000-0000-0000-0000-000000000001')<>1 then raise exception 'Council cannot read claimed history'; end if;
 if (select count(*) from public.ft_reports where id='a3000000-0000-0000-0000-000000000004')<>1 then raise exception 'Council did not receive the tree report'; end if;
 begin perform public.ft_claim_tree('a3000000-0000-0000-0000-000000000001','a2000000-0000-0000-0000-000000000001'); raise exception 'Tree claimed twice'; exception when raise_exception then if sqlerrm not like 'Tree not found%' then raise; end if; end;
end $$;
set local request.jwt.claim.sub='a1000000-0000-0000-0000-000000000001';
do $$ begin
 update public.ft_trees set condition='Healthy' where id='a3000000-0000-0000-0000-000000000001';
 if found then raise exception 'Contributor still edits a claimed tree'; end if;
end $$;
-- 7: only administrators hide records; hidden trees disappear for everyone else,
-- with their observation notes and photos.
do $$ begin begin perform public.ft_set_tree_hidden('a3000000-0000-0000-0000-000000000003',true); raise exception 'Non-admin hid a tree'; exception when raise_exception then if sqlerrm<>'Administrator access required' then raise; end if; end; end $$;
set local request.jwt.claims='{"app_metadata":{"provider":"google"}}';
select public.ft_sync_record('a3000000-0000-0000-0000-000000000005','trees','{"authority_id":"","lat":"3","lng":"101","condition":"Healthy","road":"W","landmark":"Wrong","district":"D","town":"D"}',now());
select public.ft_sync_record('a3000000-0000-0000-0000-000000000006','inspections','{"tree_id":"a3000000-0000-0000-0000-000000000005","condition":"Healthy","notes":"Note on a wrong record","photo":"data:image/jpeg;base64,AA=="}',now());
set local request.jwt.claim.sub='a1000000-0000-0000-0000-000000000003';
select public.ft_set_tree_hidden('a3000000-0000-0000-0000-000000000003',true);
select public.ft_set_tree_hidden('a3000000-0000-0000-0000-000000000005',true);
do $$ begin
 if (select count(*) from public.ft_trees where hidden)<>2 then raise exception 'Admin cannot see hidden trees'; end if;
 if (select count(*) from public.ft_inspections where tree_id in ('a3000000-0000-0000-0000-000000000003','a3000000-0000-0000-0000-000000000005'))<>2 then raise exception 'Admin cannot review observations of hidden trees'; end if;
end $$;
set local request.jwt.claim.sub='a1000000-0000-0000-0000-000000000002';
do $$ begin
 if exists(select 1 from public.ft_inspections where tree_id='a3000000-0000-0000-0000-000000000003') then raise exception 'Council sees observations of its hidden tree'; end if;
 if not exists(select 1 from public.ft_inspections where tree_id='a3000000-0000-0000-0000-000000000001') then raise exception 'Visible council tree lost its observations'; end if;
end $$;
set local request.jwt.claim.sub='a1000000-0000-0000-0000-000000000001';
do $$ begin
 if exists(select 1 from public.ft_inspections where tree_id='a3000000-0000-0000-0000-000000000005') then raise exception 'Signed-in user sees observations of a hidden tree'; end if;
end $$;
set local role anon;
set local request.jwt.claim.sub='';
set local request.jwt.claims='{}';
do $$ begin
 if exists(select 1 from public.ft_trees where id='a3000000-0000-0000-0000-000000000003') then raise exception 'Hidden tree visible to public'; end if;
 if exists(select 1 from public.ft_tree_reports('a3000000-0000-0000-0000-000000000003')) then raise exception 'Reports of hidden tree visible'; end if;
 if exists(select 1 from public.ft_inspections where tree_id='a3000000-0000-0000-0000-000000000005') then raise exception 'Public sees notes and photos of a hidden tree'; end if;
end $$;
rollback;
-- Pilot safeguards: hourly limits (retries never blocked) and private feedback.
begin;
insert into auth.users(id) values ('b1000000-0000-0000-0000-000000000001'),('b1000000-0000-0000-0000-000000000002');
insert into public.ft_admins values ('b1000000-0000-0000-0000-000000000002');
set local role authenticated;
set local request.jwt.claim.sub='b1000000-0000-0000-0000-000000000001';
set local request.jwt.claims='{"app_metadata":{"provider":"google"}}';
do $$ begin
 for i in 1..100 loop
  insert into public.ft_trees(lat,lng,condition,data) values (3,101,'Healthy','{"road":"A","landmark":"A","district":"A","town":"A"}');
 end loop;
 begin
  insert into public.ft_trees(lat,lng,condition,data) values (3,101,'Healthy','{"road":"A","landmark":"A","district":"A","town":"A"}');
  raise exception 'Hourly tree limit not enforced';
 exception when raise_exception then if sqlerrm not like 'Too many submissions%' then raise; end if; end;
end $$;
-- Re-sending a record that already exists (offline retry) is still accepted.
select public.ft_sync_record((select id from public.ft_trees limit 1),'trees','{"authority_id":"","lat":"3","lng":"101","condition":"Healthy","road":"A","landmark":"A","district":"A","town":"A"}',now());
-- Feedback: anyone can send; only administrators read.
insert into public.ft_feedback(message,page) values ('Signed-in feedback','trees');
set local role anon;
set local request.jwt.claim.sub='';
set local request.jwt.claims='{}';
insert into public.ft_feedback(message,contact) values ('Anonymous feedback','012-345 6789');
do $$ begin
 begin perform * from public.ft_feedback; raise exception 'Public can read feedback'; exception when insufficient_privilege then null; end;
end $$;
set local role authenticated;
set local request.jwt.claim.sub='b1000000-0000-0000-0000-000000000001';
do $$ begin if exists(select 1 from public.ft_feedback) then raise exception 'Non-admin can read feedback'; end if; end $$;
set local request.jwt.claim.sub='b1000000-0000-0000-0000-000000000002';
do $$ begin
 if (select count(*) from public.ft_feedback)<>2 then raise exception 'Administrator cannot read feedback'; end if;
 if (select created_by from public.ft_feedback where message='Signed-in feedback')<>'b1000000-0000-0000-0000-000000000001' then raise exception 'Feedback sender not recorded'; end if;
end $$;
rollback;
-- Acknowledged status and the nightly clean-up.
begin;
insert into auth.users(id) values ('c1000000-0000-0000-0000-000000000001');
insert into public.ft_trees(id,created_by,lat,lng,condition,data,hidden,hidden_at) values
 ('c3000000-0000-0000-0000-000000000001','c1000000-0000-0000-0000-000000000001',3,101,'Healthy','{"road":"A","landmark":"A","district":"A","town":"A"}',true,now()-interval '31 days'),
 ('c3000000-0000-0000-0000-000000000002','c1000000-0000-0000-0000-000000000001',3,101,'Healthy','{"road":"A","landmark":"A","district":"A","town":"A"}',true,now()-interval '5 days'),
 ('c3000000-0000-0000-0000-000000000003','c1000000-0000-0000-0000-000000000001',3,101,'Healthy','{"road":"A","landmark":"A","district":"A","town":"A"}',false,null);
insert into public.ft_inspections(tree_id,condition,notes,created_by) values ('c3000000-0000-0000-0000-000000000001','Healthy','x','c1000000-0000-0000-0000-000000000001');
insert into public.ft_reports(id,tree_id,lat,lng,data) values
 ('c5000000-0000-0000-0000-000000000001','c3000000-0000-0000-0000-000000000001',3,101,'{"road":"A","landmark":"A","problem":"P","description":"Old","photo":""}'),
 ('c5000000-0000-0000-0000-000000000002',null,3,101,'{"road":"A","landmark":"A","problem":"P","description":"Recent"}');
do $$ begin
 begin update public.ft_reports set status='Investigating' where id='c5000000-0000-0000-0000-000000000002'; raise exception 'Old status accepted';
 exception when check_violation then null; end;
end $$;
update public.ft_reports set status='Resolved';
update public.ft_reports set status_changed=now()-interval '91 days' where id='c5000000-0000-0000-0000-000000000001';
-- Hiding stamps the time; un-hiding clears it.
update public.ft_trees set hidden=true where id='c3000000-0000-0000-0000-000000000003';
do $$ begin if (select hidden_at from public.ft_trees where id='c3000000-0000-0000-0000-000000000003') is null then raise exception 'hidden_at not stamped'; end if; end $$;
update public.ft_trees set hidden=false where id='c3000000-0000-0000-0000-000000000003';
do $$ begin if (select hidden_at from public.ft_trees where id='c3000000-0000-0000-0000-000000000003') is not null then raise exception 'hidden_at not cleared'; end if; end $$;
insert into public.ft_feedback(created,message) values (now()-interval '13 months','old'),(now(),'new');
do $$ declare r jsonb; begin
 r:=ft_private.purge();
 if exists(select 1 from public.ft_trees where id='c3000000-0000-0000-0000-000000000001') then raise exception 'Tree hidden 31 days not deleted'; end if;
 if not exists(select 1 from public.ft_trees where id='c3000000-0000-0000-0000-000000000002') then raise exception 'Recently hidden tree deleted'; end if;
 if (select tree_id from public.ft_reports where id='c5000000-0000-0000-0000-000000000001') is not null then raise exception 'Report not unlinked'; end if;
 if (select data from public.ft_reports where id='c5000000-0000-0000-0000-000000000001') ? 'photo' or (select data->>'description' from public.ft_reports where id='c5000000-0000-0000-0000-000000000001')<>'Removed after 90 days' then raise exception 'Old resolved report not trimmed'; end if;
 if (select data->>'description' from public.ft_reports where id='c5000000-0000-0000-0000-000000000002')<>'Recent' then raise exception 'Recent report trimmed'; end if;
 if exists(select 1 from public.ft_feedback where message='old') or not exists(select 1 from public.ft_feedback where message='new') then raise exception 'Feedback purge wrong'; end if;
end $$;
set local role authenticated;
do $$ begin
 begin perform ft_private.purge(); raise exception 'App users can run purge'; exception when insufficient_privilege then null; end;
end $$;
rollback;
-- Take-over is limited to councils in the tree's state, even for administrators.
begin;
insert into auth.users(id) values ('d1000000-0000-0000-0000-000000000001');
insert into public.ft_admins values ('d1000000-0000-0000-0000-000000000001');
insert into public.ft_authorities(id,name,state) values ('d2000000-0000-0000-0000-000000000001','Shah Alam test','Selangor');
insert into public.ft_memberships(user_id,authority_id) values ('d1000000-0000-0000-0000-000000000001','d2000000-0000-0000-0000-000000000001');
insert into public.ft_trees(id,created_by,lat,lng,condition,data) values
 ('d3000000-0000-0000-0000-000000000001','d1000000-0000-0000-0000-000000000001',3.2,102.4,'Healthy','{"road":"A","landmark":"A","district":"Bera","town":"A","state":"Pahang"}'),
 ('d3000000-0000-0000-0000-000000000002','d1000000-0000-0000-0000-000000000001',3.07,101.5,'Healthy','{"road":"A","landmark":"A","district":"Petaling","town":"A","state":"Selangor"}');
set local role authenticated;
set local request.jwt.claim.sub='d1000000-0000-0000-0000-000000000001';
set local request.jwt.claims='{"app_metadata":{"provider":"google"}}';
do $$ begin
 begin perform public.ft_claim_tree('d3000000-0000-0000-0000-000000000001','d2000000-0000-0000-0000-000000000001'); raise exception 'Out-of-state take-over allowed';
 exception when raise_exception then if sqlerrm not like 'This tree is in Pahang%' then raise; end if; end;
end $$;
select public.ft_claim_tree('d3000000-0000-0000-0000-000000000002','d2000000-0000-0000-0000-000000000001');
rollback;
-- Plantings: claim with photo + accurate GPS, private certificate, verification.
begin;
insert into auth.users(id) values ('e1000000-0000-0000-0000-000000000001'),('e1000000-0000-0000-0000-000000000002'),('e1000000-0000-0000-0000-000000000003'),('e1000000-0000-0000-0000-000000000004');
insert into public.ft_admins values ('e1000000-0000-0000-0000-000000000003');
insert into public.ft_authorities(id,name,state) values ('e2000000-0000-0000-0000-000000000001','Planting council','Selangor');
insert into public.ft_memberships(user_id,authority_id) values ('e1000000-0000-0000-0000-000000000002','e2000000-0000-0000-0000-000000000001');
set local role authenticated;
set local request.jwt.claims='{"app_metadata":{"provider":"google"}}';
set local request.jwt.claim.sub='e1000000-0000-0000-0000-000000000001';
-- Planter registers a council tree and a community tree, claiming both (offline path).
select public.ft_sync_record('e3000000-0000-0000-0000-000000000001','trees','{"authority_id":"","lat":"3","lng":"101","condition":"Healthy","road":"A","landmark":"A","district":"Petaling","town":"A","state":"Selangor","photo":"data:image/jpeg;base64,AAAA","accuracy":"8","nickname":"Pokok Harapan","planted_by_me":"yes","planter_name":"Aisyah Rahman","planted_on":"2026-12-01"}',now());
do $$ begin
 if (select data ? 'planter_name' or data ? 'planted_by_me' from public.ft_trees where id='e3000000-0000-0000-0000-000000000001') then raise exception 'Planter details leaked into the public tree record'; end if;
 if (select status from public.ft_plantings where tree_id='e3000000-0000-0000-0000-000000000001')<>'Pending' then raise exception 'Claim not saved'; end if;
 -- Retrying the upload never duplicates.
 perform public.ft_sync_record('e3000000-0000-0000-0000-000000000001','trees','{"authority_id":"","lat":"3","lng":"101","condition":"Healthy","road":"A","landmark":"A","district":"Petaling","town":"A","photo":"data:image/jpeg;base64,AAAA","accuracy":"8","planted_by_me":"yes","planter_name":"Aisyah Rahman"}',now());
 -- A planter cannot acknowledge their own claim.
 begin perform public.ft_review_planting('e3000000-0000-0000-0000-000000000001',true); raise exception 'Self-acknowledged';
 exception when raise_exception then if sqlerrm not like 'Only the tree%' then raise; end if; end;
 -- No claim without accurate GPS, but the tree itself is still saved.
 perform public.ft_sync_record('e3000000-0000-0000-0000-000000000002','trees','{"authority_id":"","lat":"3","lng":"101","condition":"Healthy","road":"A","landmark":"A","district":"A","town":"A","photo":"data:image/jpeg;base64,AAAA","accuracy":"149","planted_by_me":"yes","planter_name":"Aisyah Rahman"}',now());
 if not exists(select 1 from public.ft_trees where id='e3000000-0000-0000-0000-000000000002') then raise exception 'Refused claim blocked its tree'; end if;
 if exists(select 1 from public.ft_plantings where tree_id='e3000000-0000-0000-0000-000000000002') then raise exception 'Claim accepted with poor GPS'; end if;
 -- Nobody can claim a tree someone else registered.
 begin insert into public.ft_plantings(tree_id,planter_name,planted_on) values ('e3000000-0000-0000-0000-000000000001','X Y',current_date); raise exception 'Double claim';
 exception when unique_violation then null; end;
 perform public.ft_set_nickname('e3000000-0000-0000-0000-000000000001','Pokok Harapan Aisyah');
end $$;
-- Another contributor: cannot see the claim or rename the tree.
set local request.jwt.claim.sub='e1000000-0000-0000-0000-000000000004';
do $$ begin
 if exists(select 1 from public.ft_plantings) then raise exception 'Strangers can see plantings'; end if;
 begin perform public.ft_set_nickname('e3000000-0000-0000-0000-000000000001','Mine now'); raise exception 'Stranger renamed tree';
 exception when raise_exception then if sqlerrm not like 'Only the person%' then raise; end if; end;
 if (select status from public.ft_tree_planting('e3000000-0000-0000-0000-000000000001'))<>'Pending' then raise exception 'Public planting status missing'; end if;
end $$;
-- Council staff cannot verify a community tree; an administrator can.
set local request.jwt.claim.sub='e1000000-0000-0000-0000-000000000002';
do $$ begin
 if exists(select 1 from public.ft_plantings) then raise exception 'Council sees community planting'; end if;
 begin perform public.ft_review_planting('e3000000-0000-0000-0000-000000000001',true); raise exception 'Council verified community tree';
 exception when raise_exception then if sqlerrm not like 'Planting claim not found%' and sqlerrm not like 'Only the tree%' then raise; end if; end;
end $$;
set local request.jwt.claim.sub='e1000000-0000-0000-0000-000000000003';
do $$ declare cert text; begin
 begin perform public.ft_review_planting('e3000000-0000-0000-0000-000000000001',false,''); raise exception 'Declined without a reason';
 exception when raise_exception then if sqlerrm not like 'Tell the planter%' then raise; end if; end;
 cert:=public.ft_review_planting('e3000000-0000-0000-0000-000000000001',true);
 if cert !~ '^FMT-[0-9]{4}-[0-9]{5}$' then raise exception 'Bad certificate number %',cert; end if;
 if (select acknowledged_by from public.ft_plantings where tree_id='e3000000-0000-0000-0000-000000000001')<>'FindMyTree administrators' then raise exception 'Acknowledger not recorded'; end if;
end $$;
-- The planter sees the certificate and can correct their name; the public sees no name.
set local request.jwt.claim.sub='e1000000-0000-0000-0000-000000000001';
update public.ft_plantings set planter_name='Nur Aisyah Rahman';
do $$ begin
 if (select planter_name from public.ft_plantings where certificate_no is not null)<>'Nur Aisyah Rahman' then raise exception 'Planter cannot see certificate'; end if;
 if (select data->>'nickname' from public.ft_trees where id='e3000000-0000-0000-0000-000000000001')<>'Pokok Harapan Aisyah' then raise exception 'Nickname not saved'; end if;
end $$;
do $$ begin
 begin update public.ft_plantings set status='Acknowledged'; raise exception 'Planter changed status'; exception when insufficient_privilege then null; end;
end $$;
set local role anon;
set local request.jwt.claim.sub='';
set local request.jwt.claims='{}';
do $$ begin
 begin perform * from public.ft_plantings; raise exception 'Public can read plantings'; exception when insufficient_privilege then null; end;
 if (select status from public.ft_tree_planting('e3000000-0000-0000-0000-000000000001'))<>'Acknowledged' then raise exception 'Public status wrong'; end if;
end $$;
rollback;

-- Report limits apply per source: one sender using up their allowance does not
-- block anyone else.
begin;
set local role anon;
set local request.jwt.claim.sub='';
set local request.jwt.claims='{}';
set local request.headers='{"cf-connecting-ip":"203.0.113.7"}';
do $$ begin
 for i in 1..30 loop
  insert into public.ft_reports(lat,lng,data) values (3,101,'{"road":"A","landmark":"A","problem":"P","description":"Flood"}');
 end loop;
 begin
  insert into public.ft_reports(lat,lng,data) values (3,101,'{"road":"A","landmark":"A","problem":"P","description":"Flood"}');
  raise exception 'Per-source report limit not enforced';
 exception when raise_exception then if sqlerrm not like 'Too many submissions%' then raise; end if; end;
end $$;
set local request.headers='{"cf-connecting-ip":"198.51.100.20"}';
insert into public.ft_reports(lat,lng,data) values (3,101,'{"road":"A","landmark":"A","problem":"P","description":"Genuine"}');
-- No address known: only the overall backstop applies.
set local request.headers='{}';
do $$ begin for i in 1..35 loop insert into public.ft_reports(lat,lng,data) values (3,101,'{"road":"A","landmark":"A","problem":"P","description":"No address"}'); end loop; end $$;
rollback;

-- CAPTCHA gate: with require_captcha on, anonymous reports and feedback must
-- come through the Edge Function (service key); signed-in people are unaffected.
begin;
update ft_private.settings set value='on' where key='require_captcha';
insert into auth.users(id) values ('d1000000-0000-0000-0000-000000000001');
set local role anon;
set local request.jwt.claim.sub='';
set local request.jwt.claims='{}';
set local request.headers='{"cf-connecting-ip":"203.0.113.50"}';
do $$ begin
 begin insert into public.ft_reports(lat,lng,data) values (3,101,'{"road":"A","landmark":"A","problem":"P","description":"No check"}'); raise exception 'Report accepted without the security check';
 exception when insufficient_privilege then null; end;
 begin insert into public.ft_feedback(message) values ('No check'); raise exception 'Feedback accepted without the security check';
 exception when insufficient_privilege then null; end;
 begin perform public.ft_sync_record(gen_random_uuid(),'reports','{"authority_id":"","lat":"3","lng":"101","road":"A","landmark":"A","problem":"P","description":"Queued"}',now()); raise exception 'Queued report accepted without the security check';
 exception when insufficient_privilege then null; end;
end $$;
-- An anonymous caller cannot pretend to be the Edge Function with its headers or claims.
set local request.headers='{"x-ft-source":"abc"}';
set local request.jwt.claims='{"role":"service_role"}';
do $$ begin
 begin insert into public.ft_reports(lat,lng,data) values (3,101,'{"road":"A","landmark":"A","problem":"P","description":"Guess"}'); raise exception 'Spoofed claim accepted';
 exception when insufficient_privilege then null; end;
end $$;
-- Only the Edge Function may call its submit function.
do $$ begin
 begin perform public.ft_public_submit('feedback',null,'{"message":"Sneaky"}',now()); raise exception 'Anonymous caller used the Edge Function path';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
-- Through the Edge Function: accepted, and counted per original sender.
set local role service_role;
set local request.jwt.claims='{"role":"service_role"}';
set local request.headers='{"x-ft-source":"sender-one"}';
select public.ft_public_submit('report',gen_random_uuid(),'{"authority_id":"","lat":"3","lng":"101","road":"A","landmark":"A","problem":"P","description":"Checked"}',now());
select public.ft_public_submit('feedback',null,'{"message":"Checked feedback","contact":"","page":"trees"}',now());
reset role;
do $$ begin
 if (select count(*) from public.ft_reports where data->>'description'='Checked' and status='New')<>1 then raise exception 'Edge Function report not saved as New'; end if;
 if (select count(*) from public.ft_feedback where message='Checked feedback' and created_by is null)<>1 then raise exception 'Edge Function feedback not saved'; end if;
end $$;
do $$ begin
 if (select count(*) from ft_private.submission_log where source='ip:sender-one')<>2 then raise exception 'Edge Function sender not counted per source'; end if;
end $$;
-- Signed in: no check needed.
set local role authenticated;
set local request.jwt.claim.sub='d1000000-0000-0000-0000-000000000001';
set local request.jwt.claims='{"app_metadata":{"provider":"google"}}';
set local request.headers='{}';
insert into public.ft_reports(lat,lng,data) values (3,101,'{"road":"A","landmark":"A","problem":"P","description":"Signed in"}');
rollback;

-- Feedback inbox: administrators see who sent each message; nobody else can read it.
begin;
insert into auth.users(id,email,raw_user_meta_data) values
 ('f1000000-0000-0000-0000-000000000001','admin@example.test','{}'),
 ('f1000000-0000-0000-0000-000000000002','mapper@example.test','{"full_name":"Aminah Tan"}');
insert into public.ft_admins(user_id) values ('f1000000-0000-0000-0000-000000000001');
insert into public.ft_feedback(message,created_by) values ('Signed-in note','f1000000-0000-0000-0000-000000000002');
insert into public.ft_feedback(message,contact) values ('Anonymous note','012-3456789');
set local role authenticated;
set local request.jwt.claim.sub='f1000000-0000-0000-0000-000000000002';
set local request.jwt.claims='{"sub":"f1000000-0000-0000-0000-000000000002"}';
do $$ begin
 begin perform public.ft_feedback_inbox(); raise exception 'Non-administrator read the feedback inbox';
 exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claim.sub='f1000000-0000-0000-0000-000000000001';
set local request.jwt.claims='{"sub":"f1000000-0000-0000-0000-000000000001"}';
do $$ begin
 if not exists(select 1 from public.ft_feedback_inbox() where message='Signed-in note' and sender_name='Aminah Tan' and sender_email='mapper@example.test') then raise exception 'Sender not shown to administrator'; end if;
 if not exists(select 1 from public.ft_feedback_inbox() where message='Anonymous note' and sender_id is null and contact='012-3456789') then raise exception 'Anonymous feedback missing'; end if;
end $$;
reset role;
rollback;

-- Deleting feedback: administrators only.
begin;
insert into auth.users(id,email) values ('f2000000-0000-0000-0000-000000000001','admin2@example.test'),('f2000000-0000-0000-0000-000000000002','user2@example.test');
insert into public.ft_admins(user_id) values ('f2000000-0000-0000-0000-000000000001');
insert into public.ft_feedback(id,message) values ('f2000000-0000-0000-0000-0000000000f1','Delete me');
set local role authenticated;
set local request.jwt.claim.sub='f2000000-0000-0000-0000-000000000002';
set local request.jwt.claims='{"sub":"f2000000-0000-0000-0000-000000000002"}';
delete from public.ft_feedback where id='f2000000-0000-0000-0000-0000000000f1';
reset role;
do $$ begin if not exists(select 1 from public.ft_feedback where id='f2000000-0000-0000-0000-0000000000f1') then raise exception 'Non-administrator deleted feedback'; end if; end $$;
set local role anon;
do $$ begin
 begin delete from public.ft_feedback where id='f2000000-0000-0000-0000-0000000000f1'; raise exception 'Visitor could delete feedback';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role authenticated;
set local request.jwt.claim.sub='f2000000-0000-0000-0000-000000000001';
set local request.jwt.claims='{"sub":"f2000000-0000-0000-0000-000000000001"}';
delete from public.ft_feedback where id='f2000000-0000-0000-0000-0000000000f1';
reset role;
do $$ begin if exists(select 1 from public.ft_feedback where id='f2000000-0000-0000-0000-0000000000f1') then raise exception 'Administrator could not delete feedback'; end if; end $$;
rollback;

-- Phone notifications: who is queued for what.
begin;
insert into auth.users(id,email) values
 ('f3000000-0000-0000-0000-000000000001','admin3@example.test'),
 ('f3000000-0000-0000-0000-000000000002','staff3@example.test'),
 ('f3000000-0000-0000-0000-000000000003','mapper3@example.test'),
 ('f3000000-0000-0000-0000-000000000004','admin4@example.test');
insert into public.ft_admins(user_id) values ('f3000000-0000-0000-0000-000000000001'),('f3000000-0000-0000-0000-000000000004');
insert into public.ft_authorities(id,name,state) values ('f3000000-0000-0000-0000-0000000000a1','Push council','Selangor');
insert into public.ft_memberships(user_id,authority_id) values ('f3000000-0000-0000-0000-000000000002','f3000000-0000-0000-0000-0000000000a1');
set local role authenticated;
-- A tree mapper (not staff) cannot subscribe.
set local request.jwt.claim.sub='f3000000-0000-0000-0000-000000000003';
set local request.jwt.claims='{"sub":"f3000000-0000-0000-0000-000000000003"}';
do $$ begin
 begin perform public.ft_push_subscribe('https://fcm.googleapis.com/fcm/send/m','BPpppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppp','aaaaaaaaaaaaaaaaaaaaaa'); raise exception 'Mapper subscribed';
 exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claim.sub='f3000000-0000-0000-0000-000000000001';
set local request.jwt.claims='{"sub":"f3000000-0000-0000-0000-000000000001"}';
select public.ft_push_subscribe('https://fcm.googleapis.com/fcm/send/admin','BPpppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppp','aaaaaaaaaaaaaaaaaaaaaa');
set local request.jwt.claim.sub='f3000000-0000-0000-0000-000000000004';
set local request.jwt.claims='{"sub":"f3000000-0000-0000-0000-000000000004"}';
select public.ft_push_subscribe('https://fcm.googleapis.com/fcm/send/admin4','BPpppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppp','aaaaaaaaaaaaaaaaaaaaaa');
set local request.jwt.claim.sub='f3000000-0000-0000-0000-000000000002';
set local request.jwt.claims='{"sub":"f3000000-0000-0000-0000-000000000002"}';
select public.ft_push_subscribe('https://fcm.googleapis.com/fcm/send/staff','BPpppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppp','aaaaaaaaaaaaaaaaaaaaaa','ms');
reset role;
-- Each phone keeps its language; an unknown one is read as English, and older apps (no language) get English.
-- Only real push services; a device registered by one account cannot be taken by another.
set local role authenticated;
set local request.jwt.claim.sub='f3000000-0000-0000-0000-000000000004';
set local request.jwt.claims='{"sub":"f3000000-0000-0000-0000-000000000004"}';
do $$ begin
 begin perform public.ft_push_subscribe('https://evil.example/collect','BPpppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppp','aaaaaaaaaaaaaaaaaaaaaa'); raise exception 'Non-push endpoint accepted';
 exception when check_violation then null; end;
 begin perform public.ft_push_subscribe('https://fcm.googleapis.com.evil.example/x','BPpppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppp','aaaaaaaaaaaaaaaaaaaaaa'); raise exception 'Look-alike endpoint accepted';
 exception when check_violation then null; end;
 begin perform public.ft_push_subscribe('https://fcm.googleapis.com/fcm/send/staff','BPqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq','bbbbbbbbbbbbbbbbbbbbbb'); raise exception 'Another account took over a device';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin if (select user_id from ft_private.push_subscriptions where endpoint='https://fcm.googleapis.com/fcm/send/staff')<>'f3000000-0000-0000-0000-000000000002' then raise exception 'Device moved to another account'; end if; end $$;
do $$ begin
 if (select lang from ft_private.push_subscriptions where endpoint='https://fcm.googleapis.com/fcm/send/staff')<>'ms' then raise exception 'Language not kept'; end if;
 if (select lang from ft_private.push_subscriptions where endpoint='https://fcm.googleapis.com/fcm/send/admin')<>'en' then raise exception 'Default language not English'; end if;
end $$;
-- 1. A public report without a council: both administrators, not the staff member.
set local role anon;
set local request.jwt.claim.sub='';
set local request.jwt.claims='{}';
set local request.headers='{"cf-connecting-ip":"198.51.100.77"}';
insert into public.ft_reports(id,lat,lng,data) values ('f3000000-0000-0000-0000-0000000000e1',3,101,'{"road":"Jalan Push","landmark":"A","problem":"Fallen tree","description":"Blocking road","district":"Petaling"}');
reset role;
do $$ begin
 if (select count(*) from ft_private.push_outbox where payload->>'title'='New report: Fallen tree' and payload->>'url'='./?report=f3000000-0000-0000-0000-0000000000e1')<>2 then raise exception 'New report not queued for both administrators'; end if;
 if exists(select 1 from ft_private.push_outbox where user_id='f3000000-0000-0000-0000-000000000002') then raise exception 'Staff told about an unassigned report'; end if;
end $$;
delete from ft_private.push_outbox;
-- 2. An administrator assigns it: the council's staff, not the administrator who did it.
set local role authenticated;
set local request.jwt.claim.sub='f3000000-0000-0000-0000-000000000001';
set local request.jwt.claims='{"sub":"f3000000-0000-0000-0000-000000000001"}';
select public.ft_assign_report('f3000000-0000-0000-0000-0000000000e1','f3000000-0000-0000-0000-0000000000a1');
reset role;
do $$ begin
 if (select count(*) from ft_private.push_outbox)<>1 or not exists(select 1 from ft_private.push_outbox where user_id='f3000000-0000-0000-0000-000000000002' and payload->>'title'='Report for Push council: Fallen tree' and payload->>'kind'='report-council' and payload->>'council'='Push council' and payload->>'problem'='Fallen tree') then raise exception 'Assigned report not queued for council staff only'; end if;
end $$;
delete from ft_private.push_outbox;
-- 3. Feedback from a visitor: administrators.
set local request.jwt.claim.sub='';
set local request.jwt.claims='{}';
insert into public.ft_feedback(message) values ('Please add   more trees');
do $$ begin
 if (select count(*) from ft_private.push_outbox where payload->>'title'='New feedback' and payload->>'body'='Please add more trees')<>2 then raise exception 'Feedback not queued for administrators'; end if;
end $$;
-- Only the Edge Function takes the queue.
set local role authenticated;
do $$ begin
 begin perform public.ft_push_take(); raise exception 'Signed-in user read the push queue';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
grant execute on function public.ft_push_take() to service_role;
grant execute on function public.ft_push_done(bigint[]) to service_role;
set local role service_role;
set local request.jwt.claims='{"role":"service_role"}';
do $$ begin
 if (select count(*) from public.ft_push_take() where lang='en' and payload->>'kind'='feedback' and payload->>'tag' like 'feedback-%')<>2 then raise exception 'Queue not handed to the sender with languages'; end if;
end $$;
reset role;
-- Taken alerts stay until done, and are not handed out again straight away.
do $$ begin if (select count(*) from ft_private.push_outbox where taken_at is not null and attempts=1)<>2 then raise exception 'Taken alerts not kept'; end if; end $$;
create temp table push_admin_ids as select id from ft_private.push_outbox where endpoint='https://fcm.googleapis.com/fcm/send/admin';
grant select on push_admin_ids to service_role;
set local role service_role;
set local request.jwt.claims='{"role":"service_role"}';
do $$ begin
 if exists(select 1 from public.ft_push_take()) then raise exception 'Alert handed out twice at once'; end if;
 perform public.ft_push_done(array(select id from push_admin_ids));
end $$;
reset role;
-- The other one was not delivered (push service busy): it comes back after two minutes.
update ft_private.push_outbox set taken_at=now()-interval '3 minutes';
set local role service_role;
set local request.jwt.claims='{"role":"service_role"}';
do $$ begin if (select count(*) from public.ft_push_take())<>1 then raise exception 'Undelivered alert not retried'; end if; end $$;
reset role;
-- After six tries it is dropped.
update ft_private.push_outbox set taken_at=now()-interval '3 minutes',attempts=6;
set local role service_role;
set local request.jwt.claims='{"role":"service_role"}';
do $$ begin
 if exists(select 1 from public.ft_push_take()) then raise exception 'Alert retried for ever'; end if;
 perform public.ft_push_forget(array['https://fcm.googleapis.com/fcm/send/admin4']);
end $$;
reset role;
do $$ begin if exists(select 1 from ft_private.push_outbox) then raise exception 'Queue not emptied'; end if; end $$;
-- Only the Edge Function marks alerts done; the poke carries the database's secret.
set local role authenticated;
do $$ begin
 begin perform public.ft_push_done(array[1::bigint]); raise exception 'Signed-in user marked alerts done';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin if length(coalesce(ft_private.setting('push_poke_secret'),''))<32 then raise exception 'No poke secret'; end if; end $$;
do $$ begin if exists(select 1 from ft_private.push_subscriptions where endpoint='https://fcm.googleapis.com/fcm/send/admin4') then raise exception 'Expired subscription kept'; end if; end $$;
-- Editing tree records: administrators any tree; council staff their council's
-- trees and community trees in their state; everything logged.
reset role;
insert into auth.users(id) values ('e1000000-0000-0000-0000-000000000001'),('e1000000-0000-0000-0000-000000000002'),('e1000000-0000-0000-0000-000000000003'),('e1000000-0000-0000-0000-000000000004');
insert into public.ft_admins values ('e1000000-0000-0000-0000-000000000001');
insert into public.ft_authorities(id,name,state) values ('e2000000-0000-0000-0000-000000000001','Edit Council Pahang','Pahang'),('e2000000-0000-0000-0000-000000000002','Edit Council Selangor','Selangor'),('e2000000-0000-0000-0000-000000000003','Edit Council Pahang 2','Pahang');
insert into public.ft_memberships values ('e1000000-0000-0000-0000-000000000002','e2000000-0000-0000-0000-000000000001'),('e1000000-0000-0000-0000-000000000003','e2000000-0000-0000-0000-000000000002');
insert into public.ft_trees(id,authority_id,created_by,lat,lng,condition,data) values
 ('e3000000-0000-0000-0000-000000000001',null,'e1000000-0000-0000-0000-000000000004',3.4,102.4,'Healthy','{"district":"Bera","town":"Taman Sri Triang","state":"Pahang","road":"Not recorded","landmark":"Not recorded"}'),
 ('e3000000-0000-0000-0000-000000000002','e2000000-0000-0000-0000-000000000002','e1000000-0000-0000-0000-000000000003',3.1,101.5,'Healthy','{"district":"Petaling","town":"Petaling","state":"Selangor","road":"Not recorded","landmark":"Not recorded"}');
insert into public.ft_reports(id,authority_id,tree_id,lat,lng,data) values ('e4000000-0000-0000-0000-000000000001',null,'e3000000-0000-0000-0000-000000000001',3.4,102.4,'{"problem":"Leaning tree","road":"Not recorded","landmark":"Not recorded","description":"Leaning over the road","district":"Bera","state":"Pahang"}');
set local role authenticated;
-- A signed-in member of the public cannot edit.
set local request.jwt.claim.sub='e1000000-0000-0000-0000-000000000004';
do $$ begin
 begin perform public.ft_edit_tree('e3000000-0000-0000-0000-000000000001','{"road":"Jalan X"}'); raise exception 'Public user edited a tree';
 exception when raise_exception then if sqlerrm like 'Public user%' then raise; end if; end;
 if exists(select 1 from public.ft_tree_edits) then raise exception 'Public user reads edit log'; end if;
end $$;
-- Selangor staff: not a Pahang community tree; yes their own tree, but not another state or council.
set local request.jwt.claim.sub='e1000000-0000-0000-0000-000000000003';
do $$ begin
 begin perform public.ft_edit_tree('e3000000-0000-0000-0000-000000000001','{"road":"Jalan X"}'); raise exception 'Other state staff edited a community tree';
 exception when raise_exception then if sqlerrm like 'Other state%' then raise; end if; end;
 perform public.ft_edit_tree('e3000000-0000-0000-0000-000000000002','{"road":" Jalan Templer ","landmark":"Beside bus stop","species":""}');
 if (select data->>'road' from public.ft_trees where id='e3000000-0000-0000-0000-000000000002')<>'Jalan Templer' then raise exception 'Road not saved trimmed'; end if;
 begin perform public.ft_edit_tree('e3000000-0000-0000-0000-000000000002','{"state":"Pahang"}'); raise exception 'Moved a tree outside its council state';
 exception when raise_exception then if sqlerrm like 'Moved%' then raise; end if; end;
 begin perform public.ft_edit_tree('e3000000-0000-0000-0000-000000000002','{}','e2000000-0000-0000-0000-000000000001'); raise exception 'Staff moved a tree to another council';
 exception when raise_exception then if sqlerrm like 'Staff moved%' then raise; end if; end;
 begin perform public.ft_edit_tree('e3000000-0000-0000-0000-000000000002','{"lat":"1"}'); raise exception 'Edited a protected field';
 exception when raise_exception then if sqlerrm like 'Edited%' then raise; end if; end;
 begin perform public.ft_edit_tree('e3000000-0000-0000-0000-000000000002','{"road":7}'); raise exception 'Saved a non-text value';
 exception when raise_exception then if sqlerrm like 'Saved%' then raise; end if; end;
 begin perform public.ft_edit_tree('e3000000-0000-0000-0000-000000000002','{"district":" "}'); raise exception 'Cleared the district';
 exception when raise_exception then if sqlerrm like 'Cleared%' then raise; end if; end;
 if (select count(*) from public.ft_tree_edits)<>1 then raise exception 'Edit not logged once'; end if;
 if (select changes from public.ft_tree_edits)<>'{"road":{"from":null,"to":"Jalan Templer"},"landmark":{"from":null,"to":"Beside bus stop"}}'::jsonb then raise exception 'Wrong log: %',(select changes from public.ft_tree_edits); end if;
 -- Nothing changed: nothing logged.
 perform public.ft_edit_tree('e3000000-0000-0000-0000-000000000002','{"road":"Jalan Templer"}');
 if (select count(*) from public.ft_tree_edits)<>1 then raise exception 'Empty edit logged'; end if;
end $$;
-- Pahang staff fill in the community tree and take it over in one step.
set local request.jwt.claim.sub='e1000000-0000-0000-0000-000000000002';
do $$ begin
 if exists(select 1 from public.ft_tree_edits) then raise exception 'Staff read another council''s edit log'; end if;
 begin perform public.ft_edit_tree('e3000000-0000-0000-0000-000000000001','{}','e2000000-0000-0000-0000-000000000003'); raise exception 'Staff gave a tree to a council they are not in';
 exception when raise_exception then if sqlerrm like 'Staff gave%' then raise; end if; end;
 perform public.ft_edit_tree('e3000000-0000-0000-0000-000000000001','{"road":"Jalan Besar","landmark":"Opposite the mosque"}','e2000000-0000-0000-0000-000000000001');
 if (select authority_id from public.ft_trees where id='e3000000-0000-0000-0000-000000000001')<>'e2000000-0000-0000-0000-000000000001' then raise exception 'Council not set'; end if;
 if (select authority_id from public.ft_reports where id='e4000000-0000-0000-0000-000000000001')<>'e2000000-0000-0000-0000-000000000001' then raise exception 'Report did not follow the tree'; end if;
 if (select changes->'council'->>'to' from public.ft_tree_edits where tree_id='e3000000-0000-0000-0000-000000000001')<>'Edit Council Pahang' then raise exception 'Council change not logged'; end if;
end $$;
-- An administrator moves a tree between councils (same state) and edits any tree.
set local request.jwt.claim.sub='e1000000-0000-0000-0000-000000000001';
do $$ begin
 begin perform public.ft_edit_tree('e3000000-0000-0000-0000-000000000001','{}','e2000000-0000-0000-0000-000000000002'); raise exception 'Admin gave a Pahang tree to Selangor';
 exception when raise_exception then if sqlerrm like 'Admin gave%' then raise; end if; end;
 perform public.ft_edit_tree('e3000000-0000-0000-0000-000000000001','{"planted":"2024"}','e2000000-0000-0000-0000-000000000003');
 if (select authority_id from public.ft_reports where id='e4000000-0000-0000-0000-000000000001')<>'e2000000-0000-0000-0000-000000000003' then raise exception 'Report did not move with the tree'; end if;
 -- Changing state and council together is checked against the final pair.
 perform public.ft_edit_tree('e3000000-0000-0000-0000-000000000002','{"state":"Pahang","district":"Bera"}','e2000000-0000-0000-0000-000000000001');
 -- Clearing road and town keeps the record valid.
 perform public.ft_edit_tree('e3000000-0000-0000-0000-000000000002','{"road":"","town":""}');
 if (select data->>'road'||'/'||(data->>'town') from public.ft_trees where id='e3000000-0000-0000-0000-000000000002')<>'Not recorded/Bera' then raise exception 'Cleared fields not filled in'; end if;
 if (select count(*) from public.ft_tree_edits)<>5 then raise exception 'Admin does not see every edit'; end if;
end $$;
-- The log is read-only to everyone signed in.
do $$ begin
 begin delete from public.ft_tree_edits; raise exception 'Edit log deleted';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;

import { installOffline } from './offline.js';
import { publicSubmit } from './human.js';
import { createClient } from '@supabase/supabase-js';
const config=window.FINDMYTREE_CONFIG||{};
window.cloudEnabled=Boolean(config.supabaseUrl && config.publishableKey);
if(window.cloudEnabled){
  const client=createClient(config.supabaseUrl,config.publishableKey,{global:{fetch:(url,options={})=>fetch(url,{...options,signal:options.signal?AbortSignal.any([options.signal,AbortSignal.timeout(12000)]):AbortSignal.timeout(12000)})},auth:{autoRefreshToken:navigator.onLine}});
  const unwrap=({data,error})=>{if(error)throw Error(error.message);return data;};
  let authorities=[],memberships=[],session=null,isAdmin=false;
  const treeColumns='id,authority_id,created,lat,lng,condition,condition_recorded_at,hidden,data';
  const inspectionColumns='id,tree_id,authority_id,created,condition,notes,photo,recorded_at';
  const flatten=row=>({species:'',state:'',district:'',town:'',road:'',landmark:'',...row.data,...Object.fromEntries(Object.entries(row).filter(([k])=>k!=='data')),authority:authorities.find(a=>a.id===row.authority_id)?.name||''});
  async function all(table){let result=[];for(let from=0;;from+=200){const batch=unwrap(await client.from(table).select(table==='ft_trees'?treeColumns:'*').order('id').range(from,from+199));result.push(...batch);if(batch.length<200)return result;}}
  async function identity(){const {data,error}=await client.auth.getSession();if(error)throw error;session=data.session;memberships=session?unwrap(await client.from('ft_memberships').select('authority_id').eq('user_id',session.user.id)):[];isAdmin=session?Boolean(unwrap(await client.from('ft_admins').select('user_id').eq('user_id',session.user.id)).length):false;return Boolean(session);}
  window.cloudAuth={
    exportProfile(){return {userId:session?.user.id,email:session?.user.email,authorities,memberships,isAdmin};},
    restoreProfile(p){session=p.userId?{user:{id:p.userId,email:p.email}}:null;authorities=p.authorities||[];memberships=p.memberships||[];isAdmin=p.isAdmin||false;},
    async init(){authorities=await all('ft_authorities');return identity();},
    async login(){const response=await fetch(config.supabaseUrl+'/auth/v1/settings',{headers:{apikey:config.publishableKey}});if(!response.ok)throw Error('Unable to check sign-in service. Please try again.');if(!(await response.json()).external?.google)throw Error('Google sign-in is awaiting administrator configuration. Please contact the FindMyTree administrator.');unwrap(await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:new URL('./',location.href).href}}));},
    status(){return {signedIn:Boolean(session),isAdmin,isStaff:memberships.length>0,email:session?.user.email,fullName:session?.user.user_metadata?.full_name||'',userId:session?.user.id};},
    async claimTree(id,authorityId){unwrap(await client.rpc('ft_claim_tree',{p_tree_id:id,p_authority_id:authorityId}));},
    async editTree(id,details,authorityId=null){unwrap(await client.rpc('ft_edit_tree',{p_tree_id:id,p_details:details,p_authority_id:authorityId}));},
    async setHidden(id,hidden){unwrap(await client.rpc('ft_set_tree_hidden',{p_tree_id:id,p_hidden:hidden}));},
    async reviewPlanting(treeId,acknowledge,note){return unwrap(await client.rpc('ft_review_planting',{p_tree_id:treeId,p_acknowledge:acknowledge,p_note:note||''}));},
    async setNickname(treeId,nickname){unwrap(await client.rpc('ft_set_nickname',{p_tree_id:treeId,p_nickname:nickname}));},
    async setPlanterName(treeId,name){unwrap(await client.from('ft_plantings').update({planter_name:name}).eq('tree_id',treeId).select('tree_id').single());},
    // Signed-out feedback goes through the person check when it is switched on.
    async sendFeedback(message,contact,page){if(config.turnstileSiteKey&&!session)return publicSubmit(config,'feedback',{message,contact,page});unwrap(await client.from('ft_feedback').insert({message,contact,page}));},
    async feedback(){return unwrap(await client.rpc('ft_feedback_inbox'));},
    async pushKey(){const res=await fetch(config.supabaseUrl+'/functions/v1/push-notify',{headers:{apikey:config.publishableKey}});if(!res.ok)throw Error('Notifications are not available right now.');return (await res.json()).publicKey;},
    async pushSave(endpoint,p256dh,auth,lang='en'){unwrap(await client.rpc('ft_push_subscribe',{p_endpoint:endpoint,p_p256dh:p256dh,p_auth:auth,p_lang:lang}));},
    async pushRemove(endpoint){unwrap(await client.rpc('ft_push_unsubscribe',{p_endpoint:endpoint}));},
    async deleteFeedback(id){const rows=unwrap(await client.from('ft_feedback').delete().eq('id',id).select('id'));if(!rows.length)throw Error('This feedback could not be deleted. It may already be gone, or your account is not an administrator.');},
    async assignReport(id,authorityId){unwrap(await client.rpc('ft_assign_report',{p_report_id:id,p_authority_id:authorityId||null}));},
    async requests(){return unwrap(await client.from('ft_access_requests').select('*').order('created'));},
    async requestAccess(requested_authority,full_name){unwrap(await client.from('ft_access_requests').insert({requested_authority,full_name}));},
    async review(userId,approve,authorityId){unwrap(await client.rpc('ft_review_access',{p_user_id:userId,p_approve:approve,p_authority_id:authorityId||null}));await identity();},
    async addAuthority(name,state){unwrap(await client.from('ft_authorities').insert({name,state}));authorities=await all('ft_authorities');},
    async joinAuthority(authority_id){unwrap(await client.from('ft_memberships').upsert({user_id:session.user.id,authority_id},{onConflict:'user_id,authority_id',ignoreDuplicates:true}));await identity();},
    async logout(){unwrap(await client.auth.signOut());memberships=[];session=null;isAdmin=false;},
    authorities(staff=false){return authorities.filter(a=>!staff||memberships.some(m=>m.authority_id===a.id));}
  };
  window.cloudApi=async function(path,data){
    if(!data){
      if(path==='staff')return {authenticated:await identity()};
      // A council added elsewhere since this page loaded: fetch the list again so its name shows.
      if(path==='trees'||path==='reports'){const rows=await all(path==='trees'?'ft_trees':'ft_reports');if(rows.some(r=>r.authority_id&&!authorities.some(a=>a.id===r.authority_id)))authorities=await all('ft_authorities');return rows.map(flatten);}
      if(path==='plantings'){if(!session)return [];return unwrap(await client.from('ft_plantings').select('tree_id,planter,planter_name,planted_on,status,review_note,acknowledged_by,reviewed_at,certificate_no,created').order('created',{ascending:false}).limit(1000));}
      if(path.startsWith('trees/')){const id=path.split('/')[1];const tree=unwrap(await client.from('ft_trees').select(treeColumns).eq('id',id).single());await identity();const [inspections,treeReports,planting]=await Promise.all([client.from('ft_inspections').select(inspectionColumns).eq('tree_id',id).order('created',{ascending:false}).then(unwrap),client.rpc('ft_tree_reports',{p_tree_id:id}).then(unwrap),client.rpc('ft_tree_planting',{p_tree_id:id}).then(unwrap)]);return {...flatten(tree),inspections,treeReports,planting:planting?.[0]||null};}
    }
    if(path==='trees'){
      const {lat,lng,condition,authority_id,...details}=data;
      const row=unwrap(await client.from('ft_trees').insert({authority_id:authority_id||null,lat:+lat,lng:+lng,condition,data:details}).select('id').single());return row;
    }
    if(path==='reports'){
      const {lat,lng,authority_id,tree_id,...details}=data,id=crypto.randomUUID();
      unwrap(await client.from('ft_reports').insert({id,authority_id,tree_id:tree_id||null,lat:+lat,lng:+lng,data:details}));return {id};
    }
    if(path==='inspections')return {id:unwrap(await client.rpc('ft_record_inspection',{p_tree_id:data.tree_id,p_condition:data.condition,p_notes:data.notes,p_photo:data.photo||''}))};
    if(path==='report-status'){const result=unwrap(await client.from('ft_reports').update({status:data.status}).eq('id',data.id).select('id').single());return result;}
    throw Error('Unsupported operation.');
  };
  installOffline(client,config);
}

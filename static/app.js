const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let trees = [], reports = [], plantings = [], view = 'trees', token = sessionStorage.getItem('staffToken') || '', map, markers, formMap;
const conditions = ['Healthy','Monitor','Needs attention','Dead / removed'];
const options = a => a.map(v => `<option>${esc(v)}</option>`).join('');
async function api(path, data) {
  if (window.cloudEnabled) return window.cloudApi(path, data);
  if (window.localPilot) return window.localPilotApi(path, data);
  const res = await fetch('/api/' + path, {method:data ? 'POST':'GET',headers:{'Content-Type':'application/json',...(token ? {Authorization:'Bearer '+token}: {})},...(data ? {body:JSON.stringify(data)}:{})});
  const result = await res.json(); if (!res.ok) throw Error(result.error || 'Unable to complete request.'); return result;
}
const phone=()=>matchMedia('(max-width:700px)').matches;
const T=(k,v)=>window.I18N.t(k,v);
function fitSearch(){$('#search').placeholder=T(phone()?'search.short':'search');}fitSearch();matchMedia('(max-width:700px)').addEventListener('change',fitSearch);
function toast(message) { $('#toast').textContent = message; $('#toast').style.display='block'; setTimeout(()=>$('#toast').style.display='none',5000); }
function modal(title, html) { if(formMap){formMap.stop();formMap.remove();formMap=null;} $('#modalTitle').textContent=title; $('#modalBody').innerHTML=html; if(!$('#modal').open) $('#modal').showModal(); }
$('#close').onclick=()=>$('#modal').close();
function distance(a,b) {const r=Math.PI/180,dlat=(b.lat-a.lat)*r,dlng=(b.lng-a.lng)*r;const h=Math.sin(dlat/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dlng/2)**2;return 6371000*2*Math.atan2(Math.sqrt(h),Math.sqrt(Math.max(0,1-h)));}
const shortId=id=>'#'+String(id).replace(/-/g,'').slice(0,8).toUpperCase();
const known=v=>v&&v!=='Not recorded'?v:'';
function treeTitle(t){return t.nickname||t.species||(known(t.road)?'Tree on '+t.road:known(t.landmark)?'Tree at '+t.landmark:'Tree in '+(known(t.town)||t.district||'an unnamed area'));}
function checkedOn(t){const d=t.condition_recorded_at||t.created;return d?'checked '+new Date(d).toLocaleDateString(window.I18N.locale,{day:'numeric',month:'short',year:'numeric'}):'';}
function conditionBadge(t){return `<span class="badge ${t.condition==='Healthy'?'':'warn'}">${esc(window.I18N.cond(t.condition))}</span>${checkedOn(t)?` <small class="checked">${esc(checkedOn(t))}</small>`:''}`;}
function markerIcon(condition) { return L.divIcon({className:'',html:`<div class="pin ${condition==='Healthy'?'':condition==='Monitor'?'warn':'bad'}"></div>`,iconSize:[22,22],iconAnchor:[11,11]}); }
// The explorer map starts at street level and remembers the zoom (and place) the user last chose.
const STREET_ZOOM=16;
function mapView(){try{const v=JSON.parse(localStorage.getItem('findmytree-map'));if(v&&isFinite(v.lat)&&isFinite(v.lng)&&v.zoom>=3&&v.zoom<=19)return {center:[v.lat,v.lng],zoom:v.zoom};}catch{}return {center:[3.139,101.6869],zoom:STREET_ZOOM};}
function initMap(){if(!window.L)return;$('#map').innerHTML='';const view=mapView();map=L.map('map').setView(view.center,view.zoom);map.on('moveend zoomend',()=>{const c=map.getCenter();try{localStorage.setItem('findmytree-map',JSON.stringify({lat:+c.lat.toFixed(5),lng:+c.lng.toFixed(5),zoom:map.getZoom()}));}catch{}});L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',maxZoom:19}).addTo(map);markers=L.layerGroup().addTo(map);}
// My trees badge: the number of trees you planted, coloured by the most urgent one.
// Red: a planting could not be verified, or one of your trees needs attention. Amber: waiting for acknowledgement, or a tree to monitor. Green: all acknowledged and well.
function mineBadge(mine){const b=$('#mineCount'),cond=p=>trees.find(t=>t.id===p.tree_id)?.condition;
 const tone=!mine.length?'':mine.some(p=>p.status==='Not verified'||cond(p)==='Needs attention')?'act':mine.some(p=>p.status!=='Acknowledged'||cond(p)==='Monitor')?'wait':'ok';
 b.textContent=mine.length||'';b.dataset.tone=tone;b.title=tone?T('mine.badge.'+tone):'';}
async function refresh(){trees=await api('trees');if(token){try{reports=await api('reports');}catch{token='';sessionStorage.removeItem('staffToken');reports=[];}}const account=window.cloudEnabled?window.cloudAuth.status():null;const canTriage=!window.cloudEnabled||account?.isStaff||account?.isAdmin;$('.nav[data-view="reports"]').hidden=!canTriage;plantings=window.cloudEnabled&&account?.signedIn?await api('plantings').catch(()=>[]):[];const me=account?.userId;$('.nav[data-view="mine"]').hidden=!window.cloudEnabled;$('.account-box').classList.toggle('signed-in',!!account?.signedIn);$('#plantTree').hidden=!window.cloudEnabled;$('.nav[data-view="verify"]').hidden=!(window.cloudEnabled&&(account?.isStaff||account?.isAdmin));mineBadge(plantings.filter(p=>p.planter===me));$('#verifyCount').textContent=plantings.filter(p=>p.status==='Pending'&&(p.planter!==me||account?.isAdmin)).length||'';$('.nav[data-action="manage"]').hidden=$('.nav[data-view="reports"]').hidden&&$('.nav[data-view="verify"]').hidden&&!account?.isAdmin;if($(`.nav[data-view="${view}"]`)?.hidden){view='trees';document.querySelectorAll('.nav').forEach(n=>n.classList.toggle('active',n.dataset.view==='trees'));}$('#login').textContent=window.localPilot?'Local pilot':!window.cloudEnabled?(token?'Sign out':'Staff sign in'):account?.signedIn?T('acct.signedIn'):T('acct.signIn');$('#login').setAttribute('aria-label',window.cloudEnabled&&account?.signedIn?T('acct.signedInLabel'):$('#login').textContent);if(window.cloudEnabled&&!account?.signedIn)$('#login').innerHTML=`<span class="full">${esc(T('acct.signIn'))}</span><span class="brief">${esc(T('acct.signIn.short'))}</span>`;$('#accountStatus').textContent=window.localPilot?'This device only':!window.cloudEnabled?(token?'Staff signed in':'Staff workspace'):account?.signedIn?(account.isAdmin?T('acct.admin'):account.isStaff?T('acct.staff'):T('acct.mapper')):T('acct.guest');$('#accountHint').textContent=window.cloudEnabled?(account?.signedIn?(account.email||T('acct.signedInHint')):T('acct.guestHint')):token?'You are signed in to this browser.':'Sign in to register trees and manage reports.';const shown=trees.filter(t=>!t.hidden),hiddenCount=trees.length-shown.length;$('#total').textContent=shown.length;$('#totalNote').classList.toggle('alert',!!hiddenCount);$('#totalNote').textContent=hiddenCount?T('stat.hidden',{n:hiddenCount}):T('stat.totalNote');$('#healthy').textContent=shown.filter(t=>t.condition==='Healthy').length;$('#attention').textContent=shown.filter(t=>['Monitor','Needs attention'].includes(t.condition)).length;$('#districts').textContent=new Set(shown.map(t=>t.district)).size;const selected=$('#districtFilter').value;$('#districtFilter').innerHTML=`<option value="">${esc(T('filter.district'))}</option>`+options([...new Set(trees.map(t=>t.district))].sort());$('#districtFilter').value=selected;$('#reportCount').textContent=token?reports.filter(r=>r.status!=='Resolved').length||'':'';updateManageCount();render();pushDefault();}
const VIEWS={trees:['nav.trees','tree'],reports:['nav.reports','report'],mine:['nav.mine','tree'],verify:['nav.verify','claim']};
function plantingsFor(v){const me=window.cloudEnabled?window.cloudAuth.status().userId:null,admin=window.cloudEnabled&&window.cloudAuth.status().isAdmin;return v==='mine'?plantings.filter(p=>p.planter===me):v==='verify'?plantings.filter(p=>p.status==='Pending'&&(p.planter!==me||admin)):null;}
const plantingBadge=p=>p?`<span class="badge ${p.status==='Acknowledged'?'planted':'warn'}">🌱 ${esc(p.status==='Acknowledged'?'Planting acknowledged':p.status==='Pending'?'Awaiting acknowledgement':p.status)}</span>`:'';
function render(){const q=$('#search').value.toLowerCase(),d=$('#districtFilter').value,c=$('#conditionFilter').value,treeMode=view!=='reports',claims=plantingsFor(view),claimOf=id=>claims?.find(p=>p.tree_id===id);const pool=claims?trees.filter(t=>claimOf(t.id)):trees;const items=treeMode?pool.filter(t=>(!d||t.district===d)&&(!c||(c==='attention'?['Monitor','Needs attention'].includes(t.condition):t.condition===c))&&[t.id,shortId(t.id),t.road,t.town,t.authority,t.species,t.landmark,t.nickname||''].some(v=>v.toLowerCase().includes(q.replace(/^#/,'')))):reports.filter(r=>[r.id,r.road,r.landmark,r.problem,r.status,r.district||'',r.state||'',r.authority||''].some(v=>v.toLowerCase().includes(q)));
$('#sectionTitle').textContent=T(VIEWS[view][0]);$('#resultCount').textContent=window.I18N.count(VIEWS[view][1],items.length);$('#districtFilter').hidden=$('#conditionFilter').hidden=!treeMode;markers?.clearLayers();
$('#list').innerHTML=items.length?items.map(t=>treeMode?`<button class="record" data-id="${t.id}"><h3>${esc(treeTitle(t))}</h3><p>${esc([t.nickname&&t.species,t.species&&known(t.road),known(t.landmark),known(t.town)&&t.town!==t.district?t.town:'',t.district].filter(Boolean).join(' · '))}</p>${window.cloudEnabled?`<p class="owner">${t.hidden?'Hidden · ':''}${t.authority?'Council: '+esc(t.authority):'Community recorded'}</p>`:''}<p>${conditionBadge(t)}</p>${claims?`<p>${plantingBadge(claimOf(t.id))}${view==='verify'?` <small>by ${esc(claimOf(t.id).planter_name)}</small>`:''}</p>`:''}<p class="tree-id" title="${esc(t.id)}">${shortId(t.id)}</p></button>`:`<button class="record" data-id="${t.id}"><h3>${esc(t.problem)}</h3><p>${esc(t.road)}</p><p>${esc((t.district||'District unknown')+' · '+(t.authority||'With FindMyTree administrators'))}</p><span class="badge ${t.status==='Resolved'?'':'warn'}">${esc(t.status)}</span><p>${shortId(t.id)}</p></button>`).join(''):view==='mine'?`<div class="empty"><div class="tree-symbol">🌱</div><h3>Trees you planted</h3><p>Planted a tree? Register it beside the tree and tick <strong>I planted this tree</strong>. Once the council or a FindMyTree administrator acknowledges it, your digital certificate appears here.</p><button class="secondary" id="emptyAction">Register a tree I planted</button></div>`:view==='verify'?`<div class="empty"><div class="tree-symbol">✓</div><h3>Nothing to verify</h3><p>New planting claims for trees you look after will appear here.</p></div>`:`<div class="empty"><div class="tree-symbol">♧</div><h3>${view==='trees'?'Your forest starts here':token?'No reports to review':'A workspace for officers'}</h3><p>${view==='trees'?(trees.length?'No trees match these filters.':'Stand beside a tree, capture its location, and create its first living record.'):(token?'Public reports will appear here with a location and photo.':'Sign in to review public concerns and update their progress.')}</p><button class="secondary" id="emptyAction">${view==='trees'?'Register your first tree':token?'Report a concern':'Staff sign in'}</button></div>`;
$('#emptyAction')?.addEventListener('click',()=>view==='mine'?register({planter:true}):view==='trees'?register():token?report():login());
items.forEach(t=>{if(map)L.marker([t.lat,t.lng],{icon:markerIcon(t.condition)}).addTo(markers).on('click',()=>treeMode?detail(t.id):reportDetail(t.id));});
// Only the main list: open dialogs (Manage, Districts) use the same look with their own actions.
$$('#list .record[data-id]').forEach(el=>el.onclick=()=>treeMode?detail(el.dataset.id):reportDetail(el.dataset.id));}
const $$=s=>[...document.querySelectorAll(s)];
$$('.scroll-rail').forEach(r=>r.onclick=()=>$('#list').scrollIntoView({behavior:'smooth',block:'start'}));
$$('.nav[data-view]').forEach(b=>b.onclick=()=>{if(b.dataset.view==='mine'&&window.cloudEnabled&&!window.cloudAuth.status().signedIn){toast(T('mine.signIn'));cloudLogin();return;}view=b.dataset.view;$$('.nav').forEach(n=>n.classList.toggle('active',n===b));render();if(phone())$('.explorer')?.scrollIntoView({block:'start'});});['search','districtFilter','conditionFilter'].forEach(id=>$('#'+id).addEventListener(id==='search'?'input':'change',render));
function login(){if(window.cloudEnabled){cloudLogin();return;}if(window.localPilot){toast('Local pilot mode: no staff account or shared database is connected.');return;}if(token){token='';sessionStorage.removeItem('staffToken');reports=[];refresh();return;}modal('Staff sign in',`<form id="loginForm"><p class="hint">Enter the staff access key configured by your pilot administrator.</p><label>Staff access key<input name="key" type="password" required autocomplete="current-password"></label><p class="error" role="alert"></p><button class="primary">Sign in</button></form>`);$('#loginForm').onsubmit=async e=>{e.preventDefault();token=new FormData(e.target).get('key');try{await api('staff');sessionStorage.setItem('staffToken',token);$('#modal').close();await refresh();toast('Signed in to the staff workspace.');}catch(err){token='';$('.error').textContent=err.message;}};}
$('#login').onclick=login;
function field(name,label,required=true,type='text',value=''){return `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${required?'required':''} maxlength="300" ${type==='number'?'step="any"':''}></label>`;}
function photoField(){return '<label>Photo of tree and surroundings<input name="image" type="file" accept="image/*" capture="environment"></label><img class="photo-preview" hidden alt="Selected tree photo">';}
function locationFields(t){return `<p class="hint">Stand beside the trunk, then capture GPS. Confirm the pin and add a landmark. Phone GPS may overlap nearby trees.</p><button type="button" class="secondary" id="gps">◎ Use my location</button><p id="gpsStatus" class="hint">${t?'Location copied from the selected tree.':'Tap the map to place a pin, or enter coordinates.'}</p><div id="locationMap" class="location-map"></div><div class="form-grid">${field('lat','Latitude',true,'number',t?.lat??'')}${field('lng','Longitude',true,'number',t?.lng??'')}</div><input type="hidden" name="accuracy" value=""><input type="hidden" name="locationSource" value="${t?'existing tree':'manual'}"><div class="form-grid">${field('road','Road / park / site',true,'text',t?.road||'')}${field('landmark','Landmark / position',true,'text',t?.landmark||'')}</div><div id="nearby" class="nearby"></div>`;}
function accuracyWarning(accuracy){let w=$('#accuracyWarn');if(!w){w=document.createElement('p');w.id='accuracyWarn';w.className='accuracy-warn';w.setAttribute('role','status');$('#locationMap')?.before(w);}const poor=Number(accuracy)>30;w.hidden=!poor;w.textContent=poor?`⚠ Location is only accurate to about ±${Math.round(accuracy)} m — common on a laptop or with weak GPS. Tap the map exactly where the tree stands, or try again outdoors on a phone.`:'';}
function setupLocation(onMove){const form=$('#entryForm');let pin;function update(lat,lng,source,accuracy=''){form.elements.lat.value=Number(lat).toFixed(6);form.elements.lng.value=Number(lng).toFixed(6);form.elements.accuracy.value=accuracy;form.elements.locationSource.value=source;accuracyWarning(accuracy);if(formMap){if(pin)pin.setLatLng([lat,lng]);else pin=L.marker([lat,lng]).addTo(formMap);formMap.setView([lat,lng],18);}const nearby=trees.filter(t=>distance({lat:+lat,lng:+lng},t)<Math.max(30,Number(accuracy)||0)).sort((a,b)=>distance({lat,lng},a)-distance({lat,lng},b));$('#nearby').innerHTML=nearby.length?'<p class="hint">Nearby registered trees — check these before creating a duplicate.</p>'+nearby.map(t=>`<button type="button" class="secondary" data-near="${t.id}">${esc(t.species||'Tree')} · ${esc(t.landmark)} · ${Math.round(distance({lat,lng},t))} m</button>`).join(''):'';$$('[data-near]').forEach(b=>b.onclick=()=>{if(confirm('Open this existing tree? Unsaved form entries will be discarded.'))detail(b.dataset.near);});onMove?.(+lat,+lng);}
if(window.L){formMap=L.map('locationMap',{zoomAnimation:false,fadeAnimation:false}).setView(map?.getCenter()||[3.139,101.6869],14);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap',maxZoom:19}).addTo(formMap);formMap.on('click',e=>{update(e.latlng.lat,e.latlng.lng,'map pin');$('#gpsStatus').textContent='Pin selected manually. Confirm it against landmarks.';void suggestFormDistrict(form,e.latlng.lat,e.latlng.lng);});setTimeout(()=>formMap?.invalidateSize(),50);}else $('#locationMap').textContent='Map could not load. Enter coordinates below.';
if(form.elements.lat.value&&form.elements.lng.value)update(+form.elements.lat.value,+form.elements.lng.value,'existing tree');else if(window.treeLocation?.last()){const fix=window.treeLocation.last();update(fix.lat,fix.lng,'phone GPS',String(fix.accuracy));$('#gpsStatus').textContent='Starting at your current location. Move the pin if the tree is elsewhere.';void suggestFormDistrict(form,fix.lat,fix.lng);}
['lat','lng'].forEach(k=>form.elements[k].onchange=()=>{const a=form.elements.lat.value,b=form.elements.lng.value;if(a!==''&&b!==''&&Math.abs(+a)<=90&&Math.abs(+b)<=180)update(+a,+b,'manual');});
$('#gps').onclick=async()=>{$('#gps').disabled=true;$('#gpsStatus').textContent='Finding your location…';try{const fix=await window.treeLocation.capture();if(!form.isConnected)return;const was=[+form.elements.lat.value,+form.elements.lng.value];if(was[0]&&Math.hypot((was[0]-fix.lat)*111000,(was[1]-fix.lng)*111000*Math.cos(fix.lat*Math.PI/180))>30){for(const n of ['state','district','road','town']){const el=form.elements[n];if(el?.dataset.auto&&!el.dataset.manual){el.value='';delete el.dataset.auto;if(n==='state')el.populate?.();}}form._summary?.();}update(fix.lat,fix.lng,'phone GPS',String(fix.accuracy));$('#gpsStatus').textContent=`Phone-reported accuracy: ±${fix.accuracy} m. Confirm the trunk position and nearby trees.`;void suggestFormDistrict(form,fix.lat,fix.lng);}catch(err){if(!form.isConnected)return;$('#gpsStatus').innerHTML=`<span>${esc(err.message)}</span> <span>Or tap the map where the tree stands.</span>`;}finally{$('#gps').disabled=false;}};}
async function compress(file){if(!file)return '';if(!file.type.startsWith('image/'))throw Error('Choose an image file.');const image=await createImageBitmap(file);const scale=Math.min(1,1000/Math.max(image.width,image.height));const canvas=document.createElement('canvas');canvas.width=image.width*scale;canvas.height=image.height*scale;canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);image.close();const result=canvas.toDataURL('image/jpeg',.7);if(result.length>1500000)throw Error('Photo is too large. Please choose a smaller image.');return result;}
function bindForm(endpoint,onSuccess,prepare){const form=$('#entryForm');form.elements.image?.addEventListener('change',async()=>{try{const img=$('.photo-preview');img.src=await compress(form.elements.image.files[0]);img.hidden=!img.src;}catch(e){$('.error').textContent=e.message;}});form.onsubmit=async e=>{e.preventDefault();const submit=form.querySelector('[type="submit"]');submit.disabled=true;try{const data=Object.fromEntries(new FormData(form));delete data.image;data.photo=await compress(form.elements.image?.files[0]);prepare?.(data);if(endpoint==='trees'){const nearby=trees.filter(t=>distance({lat:+data.lat,lng:+data.lng},t)<Math.max(30,+data.accuracy||0));if(nearby.length&&!confirm(`${nearby.length} registered tree(s) nearby. Have you checked these are different trees?`)){submit.disabled=false;return;}}const result=await api(endpoint,data);try{await refresh();}catch{}onSuccess(result);if(result.queued)toast('Saved on this device. Check Sync status for upload progress.');}catch(err){form.querySelector('.error').textContent=err.message;}finally{submit.disabled=false;}};}
const SPECIES=['Rain tree (Samanea saman)','Angsana (Pterocarpus indicus)','Tembusu (Fagraea fragrans)','Yellow flame (Peltophorum pterocarpum)','Mahogany (Swietenia macrophylla)','Jambu laut (Syzygium grande)','Ketapang (Terminalia catappa)','Bucida (Bucida buceras)','Flame of the forest (Delonix regia)','Golden shower (Cassia fistula)','Trumpet tree (Tabebuia rosea)','Weeping fig (Ficus benjamina)','Acacia (Acacia mangium)','Royal palm (Roystonea regia)'];
// Fill a field the officer has not typed into. Values filled automatically may be
// replaced by better ones later (street lookup beats nearest tree); typed or
// copied values are never overwritten.
function autofill(form,name,value){const el=form.elements[name];if(!el||!value||el.dataset.manual||(el.value&&!el.dataset.auto))return false;if(el.tagName==='SELECT'&&![...el.options].some(o=>o.value===value)){if(name==='authority_id')return false;el.append(new Option(value,value));}if(el.value===value)return true;el.value=value;el.dataset.auto='1';if(name==='state')el.populate?.();return true;}
function setChoice(form,name,value){const el=form.elements[name];if(!el||!value)return;if(el.tagName==='SELECT'&&![...el.options].some(o=>o.value===value)){if(name==='authority_id')return;el.append(new Option(value,value));}el.value=value;}
// Officers attending a tree should only need: pin, condition, photo. Everything
// else is filled from GPS, the street lookup, nearby registered trees and their
// last choice, and stays editable under "Address & more details".
function register(p={}){if(!token){login();return;}
 const cloud=window.cloudEnabled,mine=cloud?window.cloudAuth.authorities(true):[];
 modal(p.fromReport?'Register the reported tree':'Register a tree',`<form id="entryForm" class="quick-form"><p class="hint">${p.fromReport?'Location and address copied from the public report. At the tree, tap <strong>Use my location</strong> to place the pin exactly.':'Stand beside the trunk. The address fills in from your location — check the pin, choose the condition and save.'}</p>
<div class="locate-row"><button type="button" class="secondary" id="gps">◎ Use my location</button><span id="gpsStatus" class="hint">Tap the map to place a pin.</span></div><div id="locationMap" class="location-map"></div><p id="placeSummary" class="place-summary" aria-live="polite"></p><div id="nearby" class="nearby"></div><input type="hidden" name="accuracy" value=""><input type="hidden" name="locationSource" value="manual">
<fieldset class="choice"><legend>Condition</legend>${conditions.map(c=>`<label><input type="radio" name="condition" value="${esc(c)}" ${c===(p.condition||'Healthy')?'checked':''}><span>${esc(c)}</span></label>`).join('')}</fieldset>
<label class="photo-button"><span>📷 Take photo of the tree</span><input name="image" type="file" accept="image/*" capture="environment"></label><img class="photo-preview" hidden alt="Selected tree photo">
${cloud&&window.cloudAuth.status().signedIn?`<label class="check planted-check"><input type="checkbox" name="planted_by_me" value="yes" ${p.planter?'checked':''}> <span>🌱 <strong>I planted this tree</strong></span></label>
<div id="plantingFields" class="planting-fields" ${p.planter?'':'hidden'}><p class="hint">Give your tree a name. The council for this area, or a FindMyTree administrator, checks your photo and location. Once acknowledged, you receive a <strong>digital certificate that only you can see</strong>. Your name is never shown publicly.</p>
<label>Tree nickname (public)<input name="nickname" maxlength="40" placeholder="e.g. Pokok Harapan"></label>
<div class="form-grid"><label>Your name on the certificate (private)<input name="planter_name" maxlength="80" value="${esc(window.cloudAuth.status().fullName)}"></label><label>Date planted<input name="planted_on" type="date" max="${new Date().toLocaleDateString('en-CA')}" value="${new Date().toLocaleDateString('en-CA')}"></label></div>
<p class="hint">Needs a photo of the newly planted tree and your phone's GPS within ±30 m: stand beside it and tap <strong>Use my location</strong>.</p></div>`:''}
${cloud?(mine.length?`<label>Council<select name="authority_id"><option value="">No council — community record</option>${mine.map(a=>`<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select></label>`:'<p class="hint">Saved as a <strong>community record</strong> that anyone can see. A council can take it over when it joins FindMyTree.</p>'):field('authority','Responsible local authority')}
<details id="moreDetails"><summary>Address &amp; more details <small>filled in for you · check or add</small></summary>
<div class="form-grid">${field('road','Road / park / site',false,'text',p.road||'')}${field('landmark','Landmark (e.g. beside bus stop)',false,'text',p.landmark||'')}</div>
${districtSelects(true)}
<div class="form-grid">${field('town','Town / locality',false)}<label>Species (if known)<input name="species" list="speciesList" maxlength="300" placeholder="Optional"></label>${field('planted','Planting date / year (if known)',false)}</div><datalist id="speciesList">${SPECIES.map(x=>`<option value="${esc(x)}">`).join('')}</datalist>
<div class="form-grid">${field('lat','Latitude',true,'number',p.lat??'')}${field('lng','Longitude',true,'number',p.lng??'')}</div></details>
<p class="error" role="alert"></p><button type="submit" class="primary">${window.fieldOffline?'Save tree on device':'Create tree record'}</button></form>`);
 const form=$('#entryForm'),more=$('#moreDetails'),e=form.elements,authorityName=cloud?'authority_id':'authority';
 setupReportDistricts();setChoice(form,'state',p.state);e.state.populate?.();setChoice(form,'district',p.district);setChoice(form,authorityName,p.authority_id||p.authority);
 form.addEventListener('input',ev=>{ev.target.dataset.manual='1';delete ev.target.dataset.auto;summary();});
 form.addEventListener('change',ev=>{if(ev.target.type!=='radio'&&ev.target.type!=='file'){ev.target.dataset.manual='1';delete ev.target.dataset.auto;}summary();});
 function summary(){const where=[e.road.value,e.town.value,[e.district.value,e.state.value].filter(Boolean).join(', ')].filter(Boolean);const box=$('#placeSummary');if(!box)return;
  box.innerHTML=where.length?`<span>📍 ${esc(where.join(' · '))}</span><button type="button" class="link" id="editPlace">Edit</button>`:e.lat.value?'<span>Finding the address… or <button type="button" class="link" id="editPlace">enter it yourself</button></span>':'';
  $('#editPlace')?.addEventListener('click',()=>{more.open=true;(e.district.value?e.road:e.district).focus();});}
 form._summary=summary;
 e.planted_by_me?.addEventListener('change',()=>{$('#plantingFields').hidden=!e.planted_by_me.checked;if(e.planted_by_me.checked&&!e.lat.value)$('#gps').click();});
 const memberAuthorities=cloud?window.cloudAuth.authorities(true).map(a=>a.id):[];
 function fromNearbyTrees(lat,lng){
  const near=trees.filter(t=>Number.isFinite(+t.lat)&&Number.isFinite(+t.lng)).map(t=>[distance({lat,lng},{lat:+t.lat,lng:+t.lng}),t]).sort((a,b)=>a[0]-b[0]);
  const closest=near[0];
  if(closest&&closest[0]<=1000){const t=closest[1];autofill(form,'state',t.state);autofill(form,'district',t.district);autofill(form,'town',t.town);if(closest[0]<=100)autofill(form,'road',t.road);}
  const sameCouncil=near.find(([d,t])=>d<=2000&&(cloud?memberAuthorities.includes(t.authority_id):t.authority));
  // A council is chosen only when this spot is near trees it already manages;
  // anywhere else the tree stays a community record unless the officer picks one.
  if(sameCouncil)autofill(form,authorityName,cloud?sameCouncil[1].authority_id:sameCouncil[1].authority);
  else if(cloud){const el=e.authority_id;if(el?.dataset.auto&&!el.dataset.manual){el.value='';delete el.dataset.auto;}}
  else{try{autofill(form,authorityName,localStorage.getItem('ft-last-authority')||'');}catch{}}
  summary();}
 setupLocation(fromNearbyTrees);
 if(p.fromReport){e.locationSource.value='public report';$('#gpsStatus').textContent='Pin copied from the public report.';}
 else if(!e.lat.value||e.locationSource.value==='phone GPS')$('#gps').click(); // a recent reading shows at once; a fresh one replaces it. // the officer asked to register: start finding them right away
 summary();
 form.querySelector('[type="submit"]').addEventListener('click',()=>{if([...more.querySelectorAll('input,select')].some(el=>!el.checkValidity()))more.open=true;});
 bindForm('trees',r=>detail(r.id),data=>{
  if(data.planted_by_me==='yes'){
   const acc=Number(data.accuracy);
   if(!data.photo)throw Error('Add a photo of the tree you planted. It is how your planting is verified.');
   if(!(acc>0&&acc<=30))throw Error(acc>30?`Your location is only accurate to ±${Math.round(acc)} m. Planting claims need ±30 m or better: stand beside the tree outdoors and tap Use my location again.`:'Planting claims need your phone\'s GPS: stand beside the tree and tap Use my location.');
   data.planter_name=data.planter_name?.trim();if(!data.planter_name||data.planter_name.length<2)throw Error('Enter your name for the certificate.');
   data.nickname=data.nickname?.trim()||'';if(!data.nickname)delete data.nickname;
   if(!data.planted_on)data.planted_on=new Date().toLocaleDateString('en-CA');if(!data.planted?.trim())data.planted=data.planted_on;
  }else{delete data.nickname;delete data.planter_name;delete data.planted_on;}
  data.road=data.road?.trim()||'Not recorded';data.landmark=data.landmark?.trim()||'Not recorded';data.town=data.town?.trim()||data.district;
  try{localStorage.setItem('ft-last-authority',data[authorityName]||'');}catch{}
 });
}
$('#register').onclick=()=>register();
// Plant a tree: the same quick form with "I planted this tree" already ticked.
$('#plantTree').onclick=()=>{if(!token){toast(T('plant.signIn'));login();return;}register({planter:true});};
// Dashboard cards open the matching trees.
function showStat(key){
 const go=(district='',condition='')=>{view='trees';$$('.nav').forEach(n=>n.classList.toggle('active',n.dataset.view==='trees'));$('#search').value='';$('#districtFilter').value=district;$('#conditionFilter').value=condition;render();(phone()?$('#list'):$('.explorer')).scrollIntoView({behavior:'smooth',block:'start'});};
 if(key==='districts'){const counts={};trees.filter(t=>!t.hidden).forEach(t=>{if(t.district)counts[t.district]=(counts[t.district]||0)+1;});const list=Object.entries(counts).sort((a,b)=>b[1]-a[1]);
  modal('Districts covered',list.length?`<div class="district-list">${list.map(([d,n])=>`<button type="button" class="record" data-district="${esc(d)}"><h3>${esc(d)}</h3><p>${n} tree${n===1?'':'s'}</p></button>`).join('')}</div>`:'<p class="hint">No trees registered yet.</p>');
  $$('[data-district]').forEach(b=>b.onclick=()=>{$('#modal').close();go(b.dataset.district);});return;}
 go('',key==='healthy'?'Healthy':key==='attention'?'attention':'');
}
$$('.stat').forEach(el=>{el.onclick=()=>showStat(el.dataset.stat);el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showStat(el.dataset.stat);}};});
// Which version is running: the date this copy of the page was published.
{const d=new Date(document.lastModified);if(!isNaN(d))window.appVersionDate=d;$('#appVersion').textContent=T('version',{v:d.toLocaleString(window.I18N.locale,{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})});}
function report(t){modal('Report a problem',`<form id="entryForm"><p class="hint">Anyone can report a tree anywhere—no account or council membership needed. If there is immediate danger, contact local emergency services or your council directly. This inbox is not monitored continuously.</p><input type="hidden" name="tree_id" value="${t?.id||''}">${t?`<p class="badge">Reporting ${esc(treeTitle(t))} · ${shortId(t.id)}</p>`:'<p class="hint">Tree not registered? You can still report it. An officer will identify it during review.</p>'}${locationFields(t)}${reportDistrictFields(t)}<label>What is the concern?<select name="problem">${options(['Broken / fallen branch','Leaning tree','Damaged trunk','Unhealthy leaves','Fallen tree','Record is wrong / duplicate','Other concern'])}</select></label><label>Describe what you noticed<textarea name="description" required maxlength="1000" placeholder="What happened, and where should the officer look?"></textarea></label>${photoField()}<p class="hint">Avoid including people, vehicle plates or personal details in photos and descriptions.</p><p class="error" role="alert"></p><button type="submit" class="primary">${window.fieldOffline?'Save report for submission':'Submit report'}</button></form>`);setupReportDistricts(t);setupLocation();bindForm('reports',r=>{const f=$('#entryForm'),route=window.cloudEnabled?reportRouting(t,+f.elements.lat.value,+f.elements.lng.value):'';modal('Thank you for looking out for our trees',`${route?`<p class="route-note"><strong>${esc(route)}</strong></p>`:''}<p>${r.queued?'Saved on this device and queued for upload. It is not delivered until Sync status shows Synced.':window.localPilot?'This report is saved only in this browser. It has not been sent to any council.':'Your report has been saved.'}</p><div class="report-ref">${r.id}</div><p class="hint">${r.queued?'Keep this browser’s data until upload completes. You can close the app and reopen it to resume.':window.cloudEnabled?'Keep this reference if you contact the council. Email alerts are not enabled.':'This pilot does not send council notifications automatically.'}</p>`);});}
// Tell reporters plainly who will handle their report.
function reportRouting(t,lat,lng){if(t?.authority)return `Report recorded and sent to ${t.authority}.`;const councilNearby=Number.isFinite(lat)&&trees.some(x=>x.authority_id&&distance({lat,lng},{lat:+x.lat,lng:+x.lng})<=2000);return councilNearby?'Report recorded. A FindMyTree administrator will pass it to the responsible council.':'Report recorded, but no council is assigned to this area yet. This report will be handled by a FindMyTree administrator.';}
$('#publicReport').onclick=()=>report();
async function detail(id){try{const t=await api('trees/'+id);if(map)map.setView([t.lat,t.lng],map.getZoom());
 const cloud=window.cloudEnabled,account=cloud?window.cloudAuth.status():{},mine=cloud?window.cloudAuth.authorities(true):[];
 const community=cloud&&!t.authority_id,isMember=cloud&&mine.some(a=>a.id===t.authority_id);
 const canObserve=token&&(!cloud||community||isMember);
 const owner=cloud?(community?'<span class="badge community">Community recorded</span>':`<span class="badge council">Council: ${esc(t.authority)}</span>`):'';
 const reportsHtml=(t.treeReports||[]).length?`<h3>Reports about this tree</h3>${t.treeReports.map(r=>`<article class="history"><strong>${esc(r.problem)}</strong> <span class="badge ${r.status==='Resolved'?'':'warn'}">${esc(r.status)}</span><small>${new Date(r.created).toLocaleDateString(window.I18N.locale)}</small><p>${r.council?'Handled by '+esc(r.council):'Handled by FindMyTree administrators'}</p></article>`).join('')}`:'';
 // Only councils in the tree's state may take it over (a Selangor council cannot claim a Pahang tree).
 const claimable=mine.filter(a=>!a.state||!t.state||a.state===t.state);
 // Administrators edit any tree; staff edit their council's trees and community trees they could take over.
 const canEdit=cloud&&!t._pending&&(account.isAdmin||isMember||(community&&claimable.length>0));
 const claim=community&&claimable.length&&!t._pending&&!account.isAdmin?`<form id="claimForm" class="claim"><p class="hint">This tree was mapped by the community. Take it over so your council manages its record, observations and reports.</p>${claimable.length>1?`<label>Council<select name="authority" required>${claimable.map(a=>`<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select></label>`:`<input type="hidden" name="authority" value="${claimable[0].id}">`}<button class="secondary">Take over for ${claimable.length>1?'council':esc(claimable[0].name)}</button><p class="error" role="alert"></p></form>`:'';
 const me=cloud?account.userId:null,myClaim=cloud?plantings.find(p=>p.tree_id===t.id&&p.planter===me):null;
 const toReview=cloud?plantings.find(p=>p.tree_id===t.id&&p.status==='Pending'&&(p.planter!==me||account.isAdmin)):null;
 const day=d=>d?new Date(d).toLocaleDateString(window.I18N.locale,{day:'numeric',month:'short',year:'numeric'}):'';
 const plantingHtml=myClaim?`<section class="my-planting"><h3>🌱 You planted this tree</h3><p>${plantingBadge(myClaim)} <small>Planted ${esc(day(myClaim.planted_on))}</small></p>${myClaim.status==='Acknowledged'?`<p class="hint">Acknowledged by ${esc(myClaim.acknowledged_by)}. Thank you for growing our urban forest.</p>`:myClaim.status==='Not verified'?`<p class="error">Could not be verified: ${esc(myClaim.review_note)}</p>`:'<p class="hint">Your photo and location are being checked. Your certificate will appear here once your planting is acknowledged.</p>'}<div class="form-actions">${myClaim.status==='Acknowledged'?'<button type="button" id="viewCertificate" class="primary">View my certificate</button>':''}${myClaim.status!=='Waiting to upload'?`<button type="button" id="renameTree" class="secondary">${t.nickname?'Rename this tree':'Give this tree a name'}</button>`:''}</div></section>`
  :t.planting?`<p class="planted-note">🌱 Planted by a community member · ${esc(day(t.planting.planted_on))}${t.planting.status==='Pending'?' · awaiting acknowledgement':''}</p>`:'';
 const reviewHtml=toReview?`<section class="review-planting" id="reviewPlanting"><h3>Planting claim to verify</h3><p><strong>${esc(toReview.planter_name)}</strong> says they planted this tree on ${esc(day(toReview.planted_on))}.</p><p class="hint">Check that the photo shows a newly planted tree, that the pin (${t.accuracy?'±'+esc(t.accuracy)+' m':'accuracy unknown'}) matches the photo, and that it is not a duplicate of a nearby tree.</p><label>Note to the planter (required if you cannot verify)<input id="reviewNote" maxlength="300"></label><div class="form-actions"><button type="button" id="ackPlanting" class="primary">Acknowledge planting</button><button type="button" id="declinePlanting" class="secondary">Can't verify</button></div><p class="error" role="alert"></p></section>`:'';
 const moderate=cloud&&account.isAdmin&&!t._pending?`<button id="hideTree" class="secondary">${t.hidden?'Show this record again':'Hide this record'}</button>${myClaim?'':`<button type="button" id="adminRename" class="secondary">${t.nickname?'Edit or remove nickname':'Set a nickname'}</button>`}`:'';
 const emptyHistory=cloud&&!community&&!isMember&&!account.isAdmin?'Council inspection notes are visible to that council’s staff.':community?'No observations yet. Anyone signed in can add one.':'No inspections yet. The first registration establishes the baseline.';
 modal(treeTitle(t),`${t.hidden?'<p class="error">Hidden from the public by an administrator. Hidden records are deleted for good 30 days after hiding.</p>':''}${t.photo?`<img class="detail-photo" alt="Tree and surroundings" src="${esc(t.photo)}">`:''}${t._pending?'<p class="hint">Saved on this device · Waiting to upload</p>':''}${t._historyUnavailable?'<p class="hint">Earlier inspection notes are not cached. They will be available after reconnection.</p>':''}<p>${conditionBadge(t)} ${owner} <small title="${esc(t.id)}">${shortId(t.id)}</small></p>${t.nickname&&t.species?`<p class="hint">${esc(t.species)}</p>`:''}${plantingHtml}${reviewHtml}<div class="detail-grid">${[['Road / site',t.road],['Landmark',t.landmark],['Town / district',t.town+' / '+t.district],[cloud?'Looked after by':'Authority',cloud?(t.authority||'No council yet'):t.authority],['State',t.state||'Not recorded'],['Planting date',t.planted||'Unknown'],['Coordinates',t.lat+', '+t.lng],['Location evidence',(t.locationSource||'Manual')+(t.accuracy?' · ±'+t.accuracy+' m':'')]].map(([a,b])=>`<div><small>${a}</small>${esc(b)}</div>`).join('')}</div><div class="form-actions"><a class="secondary" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${t.lat},${t.lng}">Navigate to tree ↗</a><button id="treeReport" class="secondary">Report a problem</button>${canObserve?`<button id="inspect" class="primary">${community?'Add observation':'Add inspection'}</button>`:''}${canEdit?'<button type="button" id="editTree" class="secondary">Edit details</button>':''}</div>${claim}${reportsHtml}<section id="growthTimeline" class="growth"></section>${moderate?`<div class="form-actions moderation">${moderate}</div>`:''}`);
 $('#treeReport').onclick=()=>report(t);$('#editTree')?.addEventListener('click',()=>editTree(t));
 bindTimeline(t,{claim:myClaim,community,canObserve,emptyHistory});bindPlanting(t,myClaim,toReview);$('#inspect')?.addEventListener('click',()=>inspection(t));
 $('#claimForm')?.addEventListener('submit',async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;try{await window.cloudAuth.claimTree(t.id,e.target.elements.authority.value);await refresh();toast('Your council now manages this tree.');await detail(t.id);}catch(err){e.target.querySelector('.error').textContent=err.message;b.disabled=false;}});
 $('#hideTree')?.addEventListener('click',async()=>{if(!t.hidden&&!confirm('Hide this record from the public? You can show it again later.'))return;try{await window.cloudAuth.setHidden(t.id,!t.hidden);await refresh();toast(t.hidden?'Record is visible again.':'Record hidden from the public.');await detail(t.id);}catch(err){toast(err.message);}});
}catch(e){toast(e.message);}}
// Correcting a record (often one mapped by the public): address, species,
// planting date and, for administrators, the council looking after it.
function editTree(t){
 const account=window.cloudAuth.status(),pool=account.isAdmin?window.cloudAuth.authorities():t.authority_id?[]:window.cloudAuth.authorities(true);
 modal('Edit tree details',`<form id="editTreeForm" class="edit-tree"><p class="hint">Fill in or correct what was recorded. Each change is kept with your account and the time.</p>
<div class="form-grid">${field('road','Road / park / site',false,'text',known(t.road))}${field('landmark','Landmark (e.g. beside bus stop)',false,'text',known(t.landmark))}</div>
${districtSelects(true)}
<div class="form-grid">${field('town','Town / locality',false,'text',t.town||'')}<label>Species (if known)<input name="species" list="speciesList" maxlength="300" value="${esc(t.species||'')}"></label>${field('planted','Planting date / year (if known)',false,'text',t.planted||'')}</div><datalist id="speciesList">${SPECIES.map(x=>`<option value="${esc(x)}">`).join('')}</datalist>
${pool.length?'<label>Looked after by<select name="authority_id"></select></label>':''}
<p class="error" role="alert"></p><div class="form-actions"><button type="button" class="secondary" id="cancelEdit">Cancel</button><button type="submit" class="primary">Save changes</button></div></form>`);
 const form=$('#editTreeForm'),e=form.elements;
 setupReportDistricts(t);if(t.state&&!e.state.value){setChoice(form,'state',t.state);e.state.populate();}if(t.district&&!e.district.value)setChoice(form,'district',t.district);
 // Councils listed for the chosen state; the current one stays listed so it is never changed by accident.
 const fill=()=>{const sel=e.authority_id;if(!sel)return;const keep=sel.value||t.authority_id||'',st=e.state.value,list=pool.filter(a=>!a.state||!st||a.state===st);
  sel.innerHTML=(t.authority_id?'':'<option value="">No council yet</option>')+list.map(a=>`<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
  if(t.authority_id&&!list.some(a=>a.id===t.authority_id))sel.append(new Option(t.authority||'Current council',t.authority_id));
  sel.value=keep;if(sel.value!==keep)sel.value=t.authority_id||'';};
 fill();e.state.addEventListener('change',fill);
 $('#cancelEdit').onclick=()=>detail(t.id);
 form.onsubmit=async ev=>{ev.preventDefault();const b=form.querySelector('button[type=submit]');b.disabled=true;form.querySelector('.error').textContent='';
  const details=Object.fromEntries(['road','landmark','town','district','state','species','planted'].map(k=>[k,e[k].value.trim()]));
  const council=e.authority_id?.value||'';
  try{await window.cloudAuth.editTree(t.id,details,council&&council!==t.authority_id?council:null);await refresh();toast('Tree details saved.');await detail(t.id);}
  catch(err){form.querySelector('.error').textContent=err.message;b.disabled=false;}};
}
// Growth timeline: planting, registration and every observation, labelled with
// the tree's age (Year 1 = the first twelve months after planting).
function plantedDate(t,claim){for(const v of [claim?.planted_on,t.planting?.planted_on,t.planted]){if(!v||v==='Unknown')continue;const s=String(v).trim(),d=/^\d{4}$/.test(s)?new Date(+s,0,1):new Date(s.length===10?s+'T00:00:00':s);if(!isNaN(d)&&d<=new Date(Date.now()+864e5))return {date:d,yearOnly:/^\d{4}$/.test(s)};}return null;}
function monthsBetween(a,b){let m=(b.getFullYear()-a.getFullYear())*12+b.getMonth()-a.getMonth();if(b.getDate()<a.getDate())m--;return Math.max(0,m);}
function ageText(m){const y=Math.floor(m/12),r=m%12;if(!y)return r?`${r} month${r===1?'':'s'} old`:'Newly planted';return `${y} year${y===1?'':'s'}${r?` ${r} month${r===1?'':'s'}`:''} old`;}
function growthTimeline(t,{claim,community,canObserve,emptyHistory,newest}){
 const planted=plantedDate(t,claim),start=planted?.date,dayFmt=d=>d.toLocaleDateString(window.I18N.locale,{day:'numeric',month:'short',year:'numeric'});
 const ev=[];const reg=t.created?new Date(t.created):null;
 const samePlantDay=start&&reg&&!planted.yearOnly&&Math.abs(reg-start)<2*864e5;
 if(start&&!samePlantDay)ev.push({date:start,kind:'planted',title:'Planted',when:planted.yearOnly?String(start.getFullYear()):dayFmt(start)});
 if(reg&&!isNaN(reg))ev.push({date:reg,kind:'registered',title:samePlantDay?'Planted and registered':'Registered on FindMyTree',photo:t.photo,when:dayFmt(reg)});
 (t.inspections||[]).forEach(i=>{const d=new Date(i.recorded_at||i.created);if(!isNaN(d))ev.push({date:d,kind:'observation',title:i.condition,condition:i.condition,notes:i.notes,photo:i.photo,pending:i._pending,when:dayFmt(d)});});
 ev.sort((a,b)=>a.date-b.date||(a.kind==='planted'?-1:0));
 const group=e=>start?(e.kind==='planted'?'Planting':`Year ${Math.floor(monthsBetween(start,e.date)/12)+1}`):String(e.date.getFullYear());
 const age=e=>start&&e.kind!=='planted'?ageText(monthsBetween(start,e.date)):'';
 const obs=ev.filter(e=>e.kind==='observation'),last=ev[ev.length-1],now=new Date();
 const summary=start?`<strong>🌱 ${esc(ageText(monthsBetween(start,now)))}</strong><span>Planted ${esc(planted.yearOnly?String(start.getFullYear()):dayFmt(start))}</span>`:`<strong>Recorded since ${esc(reg?dayFmt(reg):'—')}</strong><span>Planting date unknown</span>`;
 const photos=ev.filter(e=>e.photo);
 const strip=photos.length>1?`<div class="growth-photos" aria-label="Growth in photos">${photos.map(e=>`<figure><img src="${esc(e.photo)}" alt="${esc(e.title)} · ${esc(e.when)}" loading="lazy"><figcaption>${esc(age(e)||e.when)}</figcaption></figure>`).join('')}</div>`:'';
 const overdue=canObserve&&last&&(now-last.date)>365*864e5?`<p class="growth-due">Last checked ${esc(last.when)}. Add ${community?'an observation':'an inspection'} to keep this timeline growing.</p>`:'';
 const ordered=newest?[...ev].reverse():ev;let current='';
 const items=ordered.map(e=>{const g=group(e),head=g!==current?`<li class="growth-year">${esc(g)}</li>`:'';current=g;
  return `${head}<li class="growth-item ${e.kind}"><span class="growth-dot" aria-hidden="true">${e.kind==='planted'?'🌱':e.kind==='registered'?'📍':''}</span><div><p class="growth-head"><strong>${esc(e.title)}</strong>${e.pending?' <span class="badge">Waiting to upload</span>':''}</p><small>${esc(e.when)}${age(e)?' · '+esc(age(e)):''}</small>${e.notes?`<p class="growth-notes">${esc(e.notes)}</p>`:''}${e.photo&&e.kind!=='registered'?`<img class="detail-photo" src="${esc(e.photo)}" alt="${esc(e.title)} photo" loading="lazy">`:''}</div></li>`;}).join('');
 return `<div class="growth-top"><h3>Growth timeline</h3>${ev.length>1?`<button type="button" class="link-button" id="timelineOrder">${newest?'Newest first':'Oldest first'} ⇅</button>`:''}</div><div class="growth-summary">${summary}<span>${obs.length} ${community?'observation':'inspection'}${obs.length===1?'':'s'}</span></div>${overdue}${strip}<ol class="growth-list">${items}</ol>${obs.length?'':`<p class="hint">${esc(emptyHistory)}</p>`}`;
}
function bindTimeline(t,opts){const box=$('#growthTimeline');if(!box)return;let newest=localStorage.getItem('findmytree-timeline-order')!=='oldest';
 const draw=()=>{box.innerHTML=growthTimeline(t,{...opts,newest});const b=$('#timelineOrder');if(b)b.onclick=()=>{newest=!newest;localStorage.setItem('findmytree-timeline-order',newest?'newest':'oldest');draw();};};draw();}
function bindPlanting(t,myClaim,toReview){
 const rename=async()=>{const nick=prompt('Tree nickname (up to 40 characters). Leave empty to remove it.',t.nickname||'');if(nick===null)return;try{await window.cloudAuth.setNickname(t.id,nick.slice(0,40));await refresh();toast(nick.trim()?'Tree renamed.':'Nickname removed.');await detail(t.id);}catch(err){toast(err.message);}};
 $('#renameTree')?.addEventListener('click',rename);$('#adminRename')?.addEventListener('click',rename);
 $('#viewCertificate')?.addEventListener('click',()=>certificate(t,myClaim));
 const review=async ack=>{const box=$('#reviewPlanting'),note=$('#reviewNote').value.trim();if(!ack&&!note){box.querySelector('.error').textContent='Tell the planter why it could not be verified.';$('#reviewNote').focus();return;}
  box.querySelectorAll('button').forEach(b=>b.disabled=true);try{await window.cloudAuth.reviewPlanting(t.id,ack,note);await refresh();toast(ack?'Planting acknowledged. The planter can now see their certificate.':'The planter has been told it could not be verified.');await detail(t.id);}catch(err){box.querySelector('.error').textContent=err.message;box.querySelectorAll('button').forEach(b=>b.disabled=false);}};
 $('#ackPlanting')?.addEventListener('click',()=>review(true));$('#declinePlanting')?.addEventListener('click',()=>review(false));
}
// iOS ignores window.print() in an app added to the Home Screen, so the certificate is drawn as a real PDF instead.
// Phones get the share sheet (Save to Files, Print, WhatsApp…); other devices download the file.
function certificateCanvas(box){
 const W=1240,H=1754,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
 const serif='Georgia,"Times New Roman",serif',sans='system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
 const grad=g.createLinearGradient(0,0,0,H);grad.addColorStop(0,'#fbfdf9');grad.addColorStop(1,'#f1f7f2');g.fillStyle='#fff';g.fillRect(0,0,W,H);g.fillStyle=grad;g.fillRect(70,70,W-140,H-140);
 g.strokeStyle='#205940';g.lineWidth=8;g.strokeRect(70,70,W-140,H-140);g.lineWidth=3;g.strokeRect(92,92,W-184,H-184);
 const txt=sel=>(box.querySelector(sel)?.innerText||'').trim(),max=W-360,facts=[...box.querySelectorAll('.cert-facts > div')];
 // Laid out twice: once to measure, then drawn centred (and scaled down if a long name or language needs more room).
 const layout=(k,top,ink)=>{let y=top;
  const lines=(text,font)=>{g.font=font;const out=[];for(const para of String(text).split('\n')){let line='';for(const w of para.split(/(\s+)/)){const t=line+w;if(line.trim()&&g.measureText(t.trim()).width>max){out.push(line.trim());line=w.trimStart();}else line=t;}if(line.trim())out.push(line.trim());}return out;};
  const say=(text,weight,size,family,color,gap)=>{size*=k;g.fillStyle=color;for(const l of lines(text,weight+' '+size+'px '+family)){y+=size;if(ink)g.fillText(l,W/2,y,max);y+=size*.35;}y+=gap*k;};
  g.textAlign='center';g.textBaseline='alphabetic';
  say(txt('.cert-leaf')||'🌳','',120,serif,'#183a2b',40);
  g.save();g.letterSpacing='8px';say(txt('.cert-eyebrow').toUpperCase(),'700',32,sans,'#4e7a63',24);g.restore();
  say(txt('h2'),'700',76,serif,'#174d3c',56);
  for(const el of box.children){if(el.matches('.cert-leaf,.cert-eyebrow,h2,.cert-facts,.cert-thanks'))continue;const t=el.innerText.trim();if(!t)continue;
   if(el.matches('.cert-name')){say(t,'italic',70,serif,'#183a2b',0);if(ink){g.strokeStyle='#9fbfac';g.lineWidth=2;g.beginPath();g.moveTo(W/2-320,y);g.lineTo(W/2+320,y);g.stroke();}y+=44*k;}
   else if(el.matches('.cert-tree'))say(t,'700',54,serif,'#205940',26);
   else say(t,el.querySelector('strong')?'600':'',46,serif,'#183a2b',20);}
  y+=70*k;g.textAlign='left';const row=150*k;
  facts.forEach((d,i)=>{const x=i%2?W/2+20:200,yy=y+Math.floor(i/2)*row+26*k;if(!ink)return;
   g.fillStyle='#4f6b5c';g.font=`600 ${26*k}px ${sans}`;g.fillText((d.querySelector('dt')?.innerText||'').toUpperCase(),x,yy,W/2-240);
   g.fillStyle='#183a2b';g.font=`500 ${36*k}px ${sans}`;g.fillText(d.querySelector('dd')?.innerText||'',x,yy+50*k,W/2-240);});
  y+=Math.ceil(facts.length/2)*row+20*k;g.textAlign='center';say(txt('.cert-thanks'),'italic',48,serif,'#3f6a54',0);
  return y-top;};
 const room=H-360;let k=1,h=layout(k,0,false);if(h>room){k=room/h;h=layout(k,0,false);}
 layout(k,(H-h)/2,true);return c;
}
function pdfFromJpeg(jpeg,w,h){
 const enc=new TextEncoder(),parts=[],offs=[];let len=0;const put=x=>{const b=typeof x==='string'?enc.encode(x):x;parts.push(b);len+=b.length;};
 const draw='q 595.28 0 0 841.89 0 0 cm /Im0 Do Q';
 put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
 const obj=(n,body)=>{offs[n]=len;put(n+' 0 obj\n');body();put('\nendobj\n');};
 obj(1,()=>put('<< /Type /Catalog /Pages 2 0 R >>'));
 obj(2,()=>put('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
 obj(3,()=>put('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>'));
 obj(4,()=>{put(`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);put(jpeg);put('\nendstream');});
 obj(5,()=>put(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`));
 const x=len;put('xref\n0 6\n0000000000 65535 f \n'+offs.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`);
 return new Blob(parts,{type:'application/pdf'});
}
async function saveCertificate(no){
 const box=$('#certificate');if(!box)return;const btn=$('#printCertificate');if(btn)btn.disabled=true;
 try{const c=certificateCanvas(box),b64=c.toDataURL('image/jpeg',.92).split(',')[1],bin=atob(b64),jpeg=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)jpeg[i]=bin.charCodeAt(i);
  const name=`FindMyTree-certificate${no?'-'+String(no).replace(/[^\w-]/g,''):''}.pdf`,blob=pdfFromJpeg(jpeg,c.width,c.height),file=new File([blob],name,{type:'application/pdf'});
  const phone=matchMedia('(pointer:coarse)').matches;
  if(phone&&navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:name});}catch(err){if(err.name!=='AbortError')throw err;}return;}
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);toast('Certificate saved as a PDF.');
 }catch(err){console.error(err);toast('Could not make the PDF. Please try again.');}finally{if(btn)btn.disabled=false;}
}
// The certificate is built only from the planter's own record, which only they (and administrators) can read.
function certificate(t,p){
 const day=d=>new Date(d).toLocaleDateString((window.I18N&&window.I18N.locale)||'en-GB',{day:'numeric',month:'long',year:'numeric'});
 const place=[known(t.town),t.district,t.state].filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i).join(', ');
 modal('My planting certificate',`<div class="certificate" id="certificate"><div class="cert-leaf">🌳</div><p class="cert-eyebrow">FindMyTree</p><h2>Certificate of Planting</h2><p>This certifies that</p><p class="cert-name">${esc(p.planter_name)}</p><p>planted</p>${t.nickname?`<p class="cert-tree">“${esc(t.nickname)}”</p>`:''}<p>${t.species?'a '+esc(t.species):'a tree'}${place?' in '+esc(place):''}</p><p>on <strong>${esc(day(p.planted_on))}</strong></p><dl class="cert-facts"><div><dt>Tree ID</dt><dd>${shortId(t.id)}</dd></div><div><dt>Certificate no.</dt><dd>${esc(p.certificate_no||'')}</dd></div><div><dt>Acknowledged by</dt><dd>${esc(p.acknowledged_by)}</dd></div><div><dt>Date acknowledged</dt><dd>${esc(p.reviewed_at?day(p.reviewed_at):'')}</dd></div></dl><p class="cert-thanks">Thank you for helping our urban forest grow.</p></div><div class="form-actions no-print"><button type="button" id="printCertificate" class="primary">Save as PDF / Print</button><button type="button" id="editPlanterName" class="secondary">Correct my name</button><button type="button" id="backToTree" class="secondary">Back to tree</button></div><p class="hint no-print">Only you can see this certificate. Others see only “Planted by a community member”.</p>`);
 $('#printCertificate').onclick=()=>saveCertificate(p.certificate_no);
 $('#backToTree').onclick=()=>detail(t.id);
 $('#editPlanterName').onclick=async()=>{const name=prompt('Your name as it should appear on the certificate',p.planter_name);if(!name||name.trim()===p.planter_name)return;try{await window.cloudAuth.setPlanterName(t.id,name.trim());await refresh();certificate(t,plantings.find(x=>x.tree_id===t.id)||{...p,planter_name:name.trim()});toast('Name updated.');}catch(err){toast(err.message);}};
}
function inspection(t){modal(window.cloudEnabled&&!t.authority_id?'Add an observation':'Record an inspection',`<form id="entryForm"><input type="hidden" name="tree_id" value="${t.id}"><p class="hint">${esc(t.id)} · ${esc(t.road)} · ${esc(t.landmark)}<br>Confirm the tree using its photo and surroundings before saving.</p><label>Condition<select name="condition">${options(conditions)}</select></label><label>Observations and follow-up<textarea name="notes" required maxlength="1000"></textarea></label>${photoField()}<p class="error" role="alert"></p><button type="submit" class="primary">${window.fieldOffline?'Save inspection on device':'Save inspection'}</button></form>`);$('#entryForm').elements.condition.value=t.condition;bindForm('inspections',()=>detail(t.id));}
function reportDetail(id){const r=reports.find(r=>r.id===id);modal('Review public report',`<div class="report-review">${r.photo?`<img class="detail-photo" src="${esc(r.photo)}" alt="Reported tree">`:''}<h3>${esc(r.problem)}</h3><p>${esc(r.description)}</p><p>${esc(r.road)} · ${esc(r.landmark)}</p><p>${esc(r.district||'District unknown')} · ${esc(r.state||'State unknown')}</p><p class="hint">${r.authority_id?`Assigned to ${esc(r.authority)}`:'Awaiting council assignment'}</p>${window.cloudEnabled&&window.cloudAuth.status().isAdmin&&!r.tree_id?`<form id="assignReportForm">${authorityField(false)}<div class="form-actions"><button class="secondary">${r.authority_id?'Change council':'Assign responsible council'}</button></div><p class="error" role="alert"></p></form><details class="council-request" id="newCouncil"><summary>＋ Council not in the list? Add a new council</summary><form id="newCouncilForm"><div class="form-grid"><label>New council name<input name="name" required maxlength="200" placeholder="e.g. Majlis Bandaraya Petaling Jaya"></label><label>State<input name="state" maxlength="200" value="${esc(r.state||'')}"></label></div><p class="error" role="alert"></p><button class="secondary">Add council and choose it</button></form></details>`:''}<p class="hint">${r.tree_id?'Linked tree: '+esc(r.tree_id):'Not linked to a registered tree — verify the tree and responsible council in the field.'}</p><div class="form-actions report-actions">${!r.tree_id&&token?'<button type="button" id="registerFromReport" class="secondary">＋ Register this tree</button>':''}<a class="secondary" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lng}">Navigate to reported location ↗</a></div><form id="statusForm"><label>Review status<select name="status">${options(['New','Acknowledged','Resolved'])}</select></label><p class="error" role="alert"></p><button class="primary">Update status</button></form></div>`);$('#newCouncilForm')?.addEventListener('submit',async e=>{e.preventDefault();const f=e.target,b=f.querySelector('button'),name=f.elements.name.value.trim();b.disabled=true;try{await window.cloudAuth.addAuthority(name,f.elements.state.value.trim());const sel=$('#assignReportForm select[name="authority_id"]'),added=window.cloudAuth.authorities().filter(a=>a.name===name).pop();if(added&&sel){if(![...sel.options].some(o=>o.value===added.id))sel.add(new Option(added.name,added.id));sel.value=added.id;}$('#newCouncil').open=false;f.reset();toast(T('council.added',{name}));sel?.focus();}catch(err){f.querySelector('.error').textContent=err.message;}finally{b.disabled=false;}});{const pick=$('#assignReportForm select');if(pick&&r.authority_id){if(![...pick.options].some(o=>o.value===r.authority_id))pick.add(new Option(r.authority||'Current council',r.authority_id));pick.value=r.authority_id;}}$('#assignReportForm')?.addEventListener('submit',async e=>{e.preventDefault();try{await window.cloudAuth.assignReport(r.id,e.target.elements.authority_id.value);await refresh();reportDetail(r.id);}catch(err){e.target.querySelector('.error').textContent=err.message;}});$('#registerFromReport')?.addEventListener('click',()=>register({fromReport:true,lat:r.lat,lng:r.lng,road:r.road,landmark:r.landmark,state:r.state,district:r.district,authority_id:r.authority_id,authority:r.authority,condition:'Needs attention'}));$('#statusForm').elements.status.value=r.status;$('#statusForm').onsubmit=async e=>{e.preventDefault();try{await api('report-status',{id:r.id,status:e.target.elements.status.value});await refresh();$('#modal').close();toast('Report status updated.');}catch(err){$('.error').textContent=err.message;}};}
if(window.localPilot){token='local-pilot';const notice=document.createElement('div');notice.className='local-notice';notice.innerHTML='<strong>GitHub Pages · Local pilot</strong><span>Records stay in this browser. Reports are not sent to councils. Export a backup before clearing browser data.</span><button class="secondary" id="exportPilot">Export backup</button>';document.querySelector('main').prepend(notice);$('#exportPilot').onclick=window.exportPilot;}
initMap();(async()=>{if(window.FINDMYTREE_CONFIG?.supabaseUrl&&!window.cloudApi)throw Error('Shared backend client could not load. Reload the page.');if(window.cloudEnabled){token=await window.cloudAuth.init()?'cloud-session':'';const notice=document.createElement('div');notice.className='local-notice cloud-notice';notice.innerHTML='<strong>Shared tree map</strong><span>Anyone signed in with Google can map trees. Councils look after their own trees; other reports are handled by FindMyTree administrators.</span><button class="secondary" id="refreshRecords">Refresh records</button>';document.querySelector('main').prepend(notice);if(localStorage.getItem('findmytree-pilot-v1')){const backup=document.createElement('button');backup.className='secondary';backup.textContent='Export previous local records';backup.onclick=window.exportPilot;notice.append(backup);}$('#refreshRecords').onclick=()=>refresh().catch(e=>toast(e.message));}await refresh();if(window.fieldOffline){setupFieldOffline();void window.fieldOffline.start();void window.fieldOffline.sync();}if(window.cloudEnabled){if(window.cloudAuth.status().isAdmin){const button=document.createElement('button');button.id='adminPanelButton';button.className='nav';button.dataset.i18nAria='nav.staff';button.innerHTML='<i aria-hidden="true">👥</i><span class="long" data-i18n="nav.staff"></span><span class="short" data-i18n="nav.staff.short"></span>';window.I18N.apply(button);button.onclick=adminPanel;document.querySelector('nav').insertBefore(button,$('.nav[data-action="help"]'));const fb=document.createElement('button');fb.id='feedbackNavButton';fb.className='nav';fb.dataset.i18nAria='nav.feedback';fb.innerHTML='<i aria-hidden="true">✉</i><span class="long" data-i18n="nav.feedback"></span><span class="short" data-i18n="nav.feedback.short"></span> <span id="feedbackCount"></span>';window.I18N.apply(fb);fb.onclick=feedbackInbox;document.querySelector('nav').insertBefore(fb,button);void countNewFeedback();refresh().catch(()=>{});}if(/[?&](report|feedback)=/.test(location.search)){const link=location.href;history.replaceState(null,'',location.pathname);void openFromLink(link);}}})().catch(e=>{$('#list').innerHTML='<p class="error">Unable to load records. Check your connection and reload.</p>';toast(e.message);});

function authorityField(staff, selected='') {
  const authorities=window.cloudAuth.authorities(staff);
  return `<label>Responsible local authority<select name="authority_id" required ${selected?'aria-readonly="true"':''}><option value="">Choose an authority</option>${authorities.filter(a=>!selected||a.id===selected).map(a=>`<option value="${a.id}" ${a.id===selected?'selected':''}>${esc(a.name)}</option>`).join('')}</select></label>${authorities.length?'':'<p class="hint">No authorities are configured for this account yet. Ask the administrator to add one before submitting.</p>'}`;
}
async function cloudLogin(){
  const state=window.cloudAuth.status();
  if(state.signedIn){
    let request=null;if(!state.isStaff&&!state.isAdmin){try{request=(await window.cloudAuth.requests())[0];}catch{}}
    const councils=window.cloudAuth.authorities(true).map(a=>a.name).join(', ');
    modal('Your account',`<p class="hint">Signed in as ${esc(state.email)}. You can map trees and add observations anywhere. Your name and email are not shown on the records you add.</p>${state.isAdmin?'<p>You are a FindMyTree <strong>administrator</strong>.</p>':''}${state.isStaff?`<p>Council access: <strong>${esc(councils)}</strong></p>`:request?`<p>Your council access request for <strong>${esc(request.requested_authority)}</strong> is <strong>${esc(request.status.toLowerCase())}</strong>.</p>`:state.isAdmin?'':`<details class="council-request"><summary>Work for a council? Request council access</summary><form id="accessForm"><p class="hint">Council staff manage their council’s trees and reports. An administrator approves each request.</p><label>Your full name<input name="fullName" required maxlength="200" value="${esc(state.fullName||'')}"></label><label>Council / organisation you work for<input name="council" required maxlength="200"></label><p class="error" role="alert"></p><button class="primary">Request council access</button></form></details>`}<div class="form-actions"><button id="accountFeedback" class="secondary">Send feedback</button><button id="signOut" class="secondary">Sign out</button></div>`);$('#accountFeedback').onclick=()=>feedbackForm();
    $('#signOut').onclick=async()=>{try{await stopPush().catch(()=>{});pushOffered=false;$('#pushAsk').hidden=true;await window.cloudAuth.logout();token='';reports=[];$('#adminPanelButton')?.remove();$('#modal').close();await refresh();toast('Signed out.');}catch(e){toast(e.message);}};
    $('#accessForm')?.addEventListener('submit',async e=>{e.preventDefault();try{await window.cloudAuth.requestAccess(e.target.elements.council.value,e.target.elements.fullName.value);await cloudLogin();}catch(err){e.target.querySelector('.error').textContent=err.message;}});
    return;
  }
  modal('Sign in',`<p class="hint">Sign in with Google to map trees and add observations. You do not need an account to report a concern. Council staff can request council access after signing in.</p><p class="error" role="alert"></p><button id="googleLogin" class="primary">Sign in with Google</button>`);
  $('#googleLogin').onclick=async()=>{try{await window.cloudAuth.login();}catch(e){$('.error').textContent=e.message;}};
}
async function adminPanel(){
 if(window.fieldOffline && !(await window.fieldOffline.state()).online){toast('Staff approvals require an internet connection. Your field records can still be saved.');return;}
 try{
  const requests=await window.cloudAuth.requests(),authorities=window.cloudAuth.authorities();
  modal('Staff approvals & councils',`<p class="hint">Approve an applicant for a council. Reject / revoke removes all of that applicant’s council access immediately.</p><form id="authorityForm"><div class="form-grid"><label>New council name<input name="name" required maxlength="200"></label><label>State<input name="state" maxlength="200"></label></div><p class="error" role="alert"></p><button class="secondary">Add council</button></form><h3>My field access</h3><p class="hint">${window.cloudAuth.authorities(true).length?`You already have field access to: ${window.cloudAuth.authorities(true).map(a=>esc(a.name)).join(', ')}. You can register and inspect trees for these councils.`:'Choose a council to enable tree registration and inspections.'}</p><form id="joinForm"><label>Council<select name="authority" required><option value="">Choose council</option>${authorities.map(a=>`<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select></label><button class="secondary">Grant myself field access</button><p class="error" role="alert"></p></form><h3>Access requests</h3>${requests.length?requests.map(r=>`<article class="history"><strong>${esc(r.full_name||r.email)}</strong><p>${esc(r.email)}</p><p>${esc(r.requested_authority)} · ${esc(r.status)}</p><form class="reviewForm" data-user="${r.user_id}"><label>Assign council<select name="authority"><option value="">Choose council</option>${authorities.map(a=>`<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select></label><div class="form-actions"><button class="secondary" name="decision" value="reject">Reject / revoke</button><button class="primary" name="decision" value="approve">Approve</button></div><p class="error" role="alert"></p></form></article>`).join(''):'<p class="hint">No staff requests yet.</p>'}`);
  $('#authorityForm').onsubmit=async e=>{e.preventDefault();try{await window.cloudAuth.addAuthority(e.target.elements.name.value,e.target.elements.state.value);await adminPanel();}catch(err){e.target.querySelector('.error').textContent=err.message;}};
  const joinForm=$('#joinForm'),joinButton=joinForm.querySelector('button');
  joinForm.elements.authority.onchange=()=>{const granted=window.cloudAuth.authorities(true).some(a=>a.id===joinForm.elements.authority.value);joinButton.disabled=granted;joinButton.textContent=granted?'Field access already granted':'Grant myself field access';joinForm.querySelector('.error').textContent='';};
  joinForm.onsubmit=async e=>{e.preventDefault();joinButton.disabled=true;joinButton.textContent='Saving…';try{await window.cloudAuth.joinAuthority(joinForm.elements.authority.value);toast('Your council field access is active.');await adminPanel();}catch(err){joinForm.querySelector('.error').textContent=err.message;}finally{if(joinForm.isConnected){joinButton.disabled=false;joinButton.textContent='Grant myself field access';}}};
  $$('.reviewForm').forEach(form=>form.onsubmit=async e=>{e.preventDefault();try{await window.cloudAuth.review(form.dataset.user,e.submitter.value==='approve',form.elements.authority.value);await adminPanel();}catch(err){form.querySelector('.error').textContent=err.message;}});
 }catch(e){toast(e.message);}
}

function setupFieldOffline(){
 const bar=document.createElement('section');bar.className='sync-bar';bar.setAttribute('aria-label','Offline recording and sync');bar.innerHTML='<div><strong id="syncSummary">Preparing offline storage…</strong><small id="syncHelp"></small></div><button class="secondary" id="queueButton" aria-label="Sync status" data-i18n-aria="sync.status"><span class="full" data-i18n="sync.status">Sync status</span><span class="brief" data-i18n="sync.status.short">Status</span></button>'+(window.cloudEnabled?'<button class="secondary" id="syncRefresh" aria-label="Refresh records" title="Refresh records" data-i18n-aria="sync.refresh" data-i18n-title="sync.refresh">↻</button>':'')+'<button class="primary" id="syncNow" data-i18n="sync.now">Sync now</button>';document.querySelector('main').prepend(bar);window.I18N.apply(bar);
 async function update(){const state=await window.fieldOffline.state();const waiting=state.items.filter(i=>i.status!=='synced').length+state.hiddenPending;{const net=T(state.online?'sync.online':'sync.offline'),full=state.syncing?T('sync.syncing'):waiting?T('sync.waiting',{n:waiting}):T('sync.allSynced'),brief=state.syncing?T('sync.syncing'):waiting?T('sync.waiting.short',{n:waiting}):T('sync.allSynced.short');$('#syncSummary').innerHTML=`<span class="full">${esc(net)} · ${esc(full)}</span><span class="brief">${state.online?'':esc(net)+' · '}${esc(brief)}</span>`;}$('#syncHelp').textContent=state.hiddenPending?T('sync.helpSignIn',{n:state.hiddenPending}):state.shellReady?T('sync.helpReady'):T('sync.helpPrepare');$('#syncNow').disabled=!navigator.onLine||state.syncing;bar.classList.toggle('waiting',waiting>0);bar.classList.toggle('offline',!state.online);bar.classList.toggle('needs-note',!!state.hiddenPending||!state.shellReady);}
 addEventListener('fieldqueuechange',()=>update().catch(e=>toast(e.message)));
 addEventListener('fieldsynccomplete',()=>{refresh().catch(()=>{});});
 $('#queueButton').onclick=showQueue;if($('#syncRefresh'))$('#syncRefresh').onclick=()=>refresh().then(()=>toast(T('sync.refreshed'))).catch(e=>toast(e.message));$('#syncNow').onclick=()=>window.fieldOffline.sync();void update();
}
async function showQueue(){
 const state=await window.fieldOffline.state();
 modal('Saved records & sync',`<p class="hint">Records and photos are saved on this device first. Uploads resume when this app is open with a connection. Staff records must be uploaded by the same account; sign in again if needed. Do not clear browser data before syncing.</p><div class="form-actions"><button id="queueExport" class="secondary">Export device backup</button><button id="queueSync" class="primary" ${!navigator.onLine||state.syncing?'disabled':''}>${state.syncing?'Syncing…':'Sync now'}</button></div>${state.hiddenPending?'<p class="hint">Some pending records belong to another signed-in account on this device. Sign in with that original account to view and upload them.</p>':''}<div id="queueItems">${state.items.length?state.items.sort((a,b)=>b.recordedAt.localeCompare(a.recordedAt)).map(i=>`<article class="history"><strong>${esc(i.kind==='trees'?'Tree registration':i.kind==='inspections'?'Inspection':'Public report')}</strong><p>${esc(i.data.road||i.data.tree_id||'Field record')}</p><span class="badge">${i.status==='synced'?'Synced':i.status==='attention'?'Needs attention':'Saved on device · Waiting to upload'}</span><p><small>${esc(i.id)} · ${new Date(i.recordedAt).toLocaleString(window.I18N.locale)}</small></p>${i.error?`<p class="error">${esc(i.error)}</p>`:''}${i.status!=='synced'?`<button class="secondary queue-retry" data-id="${i.id}" ${!navigator.onLine||state.syncing?'disabled':''}>Retry upload</button>`:''}</article>`).join(''):'<p class="hint">No field records saved on this device yet.</p>'}</div>`);
 $('#queueExport').onclick=()=>window.fieldOffline.export();$('#queueSync').onclick=async()=>{const btn=$('#queueSync');btn.disabled=true;btn.textContent='Syncing…';await window.fieldOffline.sync({ask:true});await showQueue();};$$('.queue-retry').forEach(b=>b.onclick=async()=>{b.disabled=true;await window.fieldOffline.retry(b.dataset.id);await showQueue();});
}

function districtSelects(required){return `<div class="form-grid"><label>State / federal territory<select name="state" id="reportState"><option value="">${required?'Choose state':'Not sure'}</option>${options(Object.keys(window.MY_DISTRICTS||{}))}</select></label><label>District<select name="district" id="reportDistrict" ${required?'required':''}><option value="">${required?'Choose district':'Not sure'}</option></select></label></div>`;}
function reportDistrictFields(t){
 return `${districtSelects(false)}<p id="districtSuggestion" class="hint">Report anywhere in Malaysia. You do not need to know the council. GPS can suggest a district using OpenStreetMap; confirm or correct it. If unsure, leave it blank and an administrator will review the location.</p>`;
}
function setupReportDistricts(t){
 const state=$('#reportState'),district=$('#reportDistrict');if(!state)return;
 const blank=district.options[0].outerHTML,populate=()=>{district.innerHTML=blank+options((window.MY_DISTRICTS||{})[state.value]||[]);};
 state.onchange=()=>{populate();state.dataset.manual='true';district.dataset.manual='true';};district.onchange=()=>{district.dataset.manual='true';};
 if(t?.state&&window.MY_DISTRICTS[t.state]){state.value=t.state;populate();if(window.MY_DISTRICTS[t.state].includes(t.district))district.value=t.district;}
 state.populate=populate;
}
async function suggestFormDistrict(form,lat,lng){
 if(!window.treeLocation)return;const status=form.querySelector('#districtSuggestion');if(status)status.textContent='Looking up the district… You can also choose it manually.';
 const place=await window.treeLocation.lookup(lat,lng);
 if(!form.isConnected||Math.abs(+form.elements.lat.value-lat)>0.00001||Math.abs(+form.elements.lng.value-lng)>0.00001)return;
 if(!place){if(status)status.textContent='District lookup unavailable. GPS is still recorded. Choose a district or leave Not sure for review.';return;}
 autofill(form,'state',place.state);if(!form.elements.state||form.elements.state.value===place.state)autofill(form,'district',place.district);
 autofill(form,'road',place.road);autofill(form,'town',place.locality);form._summary?.();
 if(status)status.textContent=place.district?`Suggested district: ${place.district}, ${place.state}. Confirm or correct the selection; this is not a council boundary check.`:'District could not be confirmed. Choose it manually or leave Not sure.';
}
let myLocationMarker,myAccuracyCircle;
$('#explorerLocate').onclick=async()=>{
 const button=$('#explorerLocate'),status=$('#explorerLocationStatus');button.disabled=true;status.textContent='Finding your GPS location…';
 try{const fix=await window.treeLocation.capture();if(map){map.setView([fix.lat,fix.lng],map.getZoom());myLocationMarker?.remove();myAccuracyCircle?.remove();myLocationMarker=L.circleMarker([fix.lat,fix.lng],{radius:7,color:'#2563eb',fillOpacity:1}).addTo(map).bindPopup('Your location — not a registered tree');myAccuracyCircle=L.circle([fix.lat,fix.lng],{radius:fix.accuracy,color:'#2563eb',weight:1,fillOpacity:.08}).addTo(map);}
 status.textContent=`Your location: ${fix.lat.toFixed(5)}, ${fix.lng.toFixed(5)} · GPS accuracy ±${fix.accuracy} m. Looking up district…`;
 const place=await window.treeLocation.lookup(fix.lat,fix.lng);status.textContent=`GPS accuracy ±${fix.accuracy} m · ${place?.district?`Suggested district: ${place.district}, ${place.state}`:'District not confirmed; select it when reporting'}. Confirm the tree’s actual position.`;
 }catch(e){status.textContent=e.message;}finally{button.disabled=false;}
};

// About, privacy and feedback: what testers need to know and a way to reply.
function help(){
 const sec=(t,b,open)=>`<details class="help-item"${open?' open':''}><summary>${t}</summary><div>${b}</div></details>`;
 const guide=T('help.sections').map(([t,b],i)=>sec(esc(t),`<p>${b}</p>`,i===0)).join('');
 const about=T('about.sections').map(([t,b])=>`<h4>${esc(t)}</h4><p>${esc(b)}</p>`).join('');
 modal(T('help.title'),`<p class="help-intro">${esc(T('help.intro'))}</p><div class="help-list">${guide}${sec(esc(T('help.about')),about)}</div>${window.cloudEnabled?`<div class="help-feedback"><p>${esc(T('help.feedbackIntro'))}</p><button type="button" class="primary" id="helpFeedback">${esc(T('help.feedback'))}</button></div>`:''}<p class="help-version">${esc($('#appVersion').textContent)}</p>`);
 $('#helpFeedback')?.addEventListener('click',()=>feedbackForm());
}
const about=help;
// First launch: no saved language, so ask before the app is used. The choice is
// saved by I18N.set (also used by Settings), so later launches skip this.
(()=>{const pick=$('#langPick');if(!pick)return;
 const show=on=>{pick.hidden=!on;document.documentElement.classList.toggle('picking',on);for(const n of document.body.children)if(n!==pick&&n.tagName!=='SCRIPT')n.inert=on;};
 pick.onclick=e=>{const b=e.target.closest('[data-lang]');if(!b)return;window.I18N.set(b.dataset.lang);show(false);scrollTo(0,0);};
 if(!pick.hidden){show(true);pick.focus();}
})();
function applyLook(){const d=document.documentElement,th=localStorage.getItem('findmytree-theme')||'light';d.dataset.theme=th==='auto'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):th;d.dataset.size=localStorage.getItem('findmytree-size')||'normal';document.querySelector('meta[name="theme-color"]').content=d.dataset.theme==='dark'?'#121a16':'#174d3c';}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',applyLook);
function settings(){
 const L=window.I18N.LANGS,cur=window.I18N.lang,th=localStorage.getItem('findmytree-theme')||'light',sz=localStorage.getItem('findmytree-size')||'normal';
 const group=(name,legend,opts,val)=>`<fieldset class="setting"><legend>${esc(legend)}</legend><div class="setting-options">${opts.map(([v,label,extra])=>`<label${extra||''}><input type="radio" name="${name}" value="${v}"${v===val?' checked':''}><span>${label}</span></label>`).join('')}</div></fieldset>`;
 modal(T('set.title'),`<form id="settingsForm">${group('lang',T('set.language'),Object.entries(L).map(([k,v])=>[k,esc(v.name),` lang="${v.html}"`]),cur)}${T('set.partial')?`<p class="hint">${esc(T('set.partial'))}</p>`:''}${group('theme',T('set.theme'),[['light','☀︎ '+esc(T('set.light'))],['dark','☾ '+esc(T('set.dark'))],['auto','◐ '+esc(T('set.auto'))]],th)}${group('size',T('set.size'),[['normal',`<b class="aa">Aa</b> ${esc(T('set.normal'))}`],['large',`<b class="aa aa-l">Aa</b> ${esc(T('set.large'))}`],['xl',`<b class="aa aa-xl">Aa</b> ${esc(T('set.xl'))}`]],sz)}<p class="hint">${esc(T('set.saved'))}</p>${pushSection()}</form>`);void pushUI();
 $('#pushToggle')?.addEventListener('click',togglePush);
 $('#settingsForm').onchange=e=>{const {name,value}=e.target;if(!name)return;
  if(name==='lang'){window.I18N.set(value);settings();return;}
  localStorage.setItem(name==='theme'?'findmytree-theme':'findmytree-size',value);applyLook();};
}
function manage(){
 const items=[['verify','nav.verify',$('#verifyCount').textContent],['reports','nav.reports',$('#reportCount').textContent]].filter(([v])=>!$(`.nav[data-view="${v}"]`).hidden);
 const admin=$('#adminPanelButton');
 modal(T('manage.title'),`<p class="hint">${esc(T('manage.intro'))}</p><div class="manage-list">${items.map(([v,k,n])=>`<button type="button" class="record" data-goto="${v}"><h3>${esc(T(k))}</h3>${n?`<span class="badge warn">${esc(n)}</span>`:''}</button>`).join('')}${$('#feedbackNavButton')?`<button type="button" class="record" data-goto="feedback"><h3>${esc(T('nav.feedback'))}</h3>${$('#feedbackCount').textContent?`<span class="badge warn">${esc($('#feedbackCount').textContent)}</span>`:''}</button>`:''}${admin?`<button type="button" class="record" data-goto="staff"><h3>${esc(T('nav.staff'))}</h3></button>`:''}</div>`);
 $$('[data-goto]').forEach(b=>b.onclick=()=>{$('#modal').close();if(b.dataset.goto==='staff'){admin.click();return;}if(b.dataset.goto==='feedback'){feedbackInbox();return;}$(`.nav[data-view="${b.dataset.goto}"]`).click();});
}
$('.nav[data-action="help"]').onclick=help;$('.nav[data-action="settings"]').onclick=settings;$('.nav[data-action="manage"]').onclick=manage;
addEventListener('languagechange-app',()=>{fitSearch();if(window.appVersionDate)$('#appVersion').textContent=T('version',{v:window.appVersionDate.toLocaleString(window.I18N.locale,{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})});dispatchEvent(new Event('fieldqueuechange'));refresh().catch(()=>{});});
// Feedback inbox (administrators). Signed-in senders are known by their Google
// account, so the administrator can reply without the sender typing contact details.
const FEEDBACK_SEEN='findmytree-feedback-seen';
// Phones show one Manage tab for all the inboxes: its count adds them up.
function updateManageCount(){$('#manageCount').textContent=['#reportCount','#verifyCount','#feedbackCount'].reduce((n,id)=>n+(+($(id)?.textContent)||0),0)||'';}
async function countNewFeedback(list){
 try{list=list||await window.cloudAuth.feedback();const seen=localStorage.getItem(FEEDBACK_SEEN)||'';const n=list.filter(f=>f.created>seen).length;const c=$('#feedbackCount');if(c)c.textContent=n||'';updateManageCount();}catch{}
}
// Reply drafts open in Gmail (a new tab), so a click always does something even
// when the computer has no email app. A plain email link stays for other apps.
function replyDraft(f){
 const who=f.sender_name?` ${f.sender_name.split(' ')[0]}`:'';
 const body=`Hi${who},\n\nThank you for your feedback on FindMyTree.\n\n\n\nBest regards,\nFindMyTree team\n\n---\nOn ${new Date(f.created).toLocaleString('en-MY',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})} you wrote:\n> ${f.message.replace(/\n/g,'\n> ')}`;
 return {subject:'Re: Your FindMyTree feedback',body};
}
function emailReply(address,f){
 const {subject,body}=replyDraft(f);
 const gmail='https://mail.google.com/mail/?view=cm&fs=1&to='+encodeURIComponent(address)+'&su='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
 const mail='mailto:'+encodeURIComponent(address)+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
 return `<a class="primary" href="${esc(gmail)}" target="_blank" rel="noopener">Reply in Gmail</a><a class="link" href="${esc(mail)}">Other email app</a>`;
}
function replyLinks(f){
 const links=[];
 if(f.sender_email)links.push(emailReply(f.sender_email,f));
 const typed=(f.contact||'').trim();
 if(typed&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)&&typed.toLowerCase()!==(f.sender_email||'').toLowerCase())links.push(emailReply(typed,f));
 const digits=typed.replace(/[\s()+-]/g,'');
 if(/^\d{8,15}$/.test(digits)){const intl=digits.startsWith('0')?'6'+digits:digits;links.push(`<a class="secondary" href="https://wa.me/${intl}?text=${encodeURIComponent('Hello, this is FindMyTree replying to your feedback: “'+f.message.slice(0,200)+'”')}" target="_blank" rel="noopener">Reply on WhatsApp</a>`,`<a class="secondary" href="tel:${esc(typed.replace(/[^\d+]/g,''))}">Call</a>`);}
 return links.length?`<div class="form-actions feedback-reply">${links.join('')}</div>`:'<p class="hint">No way to reply: sent without signing in and no contact given.</p>';
}
async function feedbackInbox(){
 if(window.fieldOffline&&!(await window.fieldOffline.state()).online){toast(T('fb.offline'));return;}
 let list;try{list=await window.cloudAuth.feedback();}catch(e){toast(e.message);return;}
 const seen=localStorage.getItem(FEEDBACK_SEEN)||'';
 modal(T('nav.feedback'),`<p class="hint">Messages from Help → Send feedback, newest first. Only administrators see this.</p>${list.length?list.map(f=>`<article class="history feedback-item"><small>${new Date(f.created).toLocaleString(window.I18N.locale)}${f.page?' · '+esc(f.page):''}${f.created>seen?' · <span class="badge warn">New</span>':''}</small><p><strong>${f.sender_id?esc(f.sender_name||f.sender_email||'Signed-in user'):'Not signed in'}</strong>${f.sender_id&&f.sender_email&&f.sender_name?` · ${esc(f.sender_email)}`:''}${f.contact?` · Contact: ${esc(f.contact)}`:''}</p>${f.sender_id?`<p><small>User ID: ${esc(f.sender_id)}</small></p>`:''}<p class="feedback-message">${esc(f.message)}</p>${replyLinks(f)}<button type="button" class="link danger feedback-delete" data-id="${esc(f.id)}">Delete</button></article>`).join(''):'<p class="hint">No feedback yet.</p>'}`);
 if(list.length)localStorage.setItem(FEEDBACK_SEEN,list[0].created);
 countNewFeedback(list);
 $$('.feedback-delete').forEach(b=>b.onclick=async()=>{
  const item=b.closest('.feedback-item');if(!confirm('Delete this feedback? This cannot be undone.'))return;
  b.disabled=true;try{await window.cloudAuth.deleteFeedback(b.dataset.id);item.remove();toast('Feedback deleted.');if(!$('.feedback-item'))$('#modalBody').insertAdjacentHTML('beforeend','<p class="hint">No feedback yet.</p>');}
  catch(e){b.disabled=false;toast(e.message);}
 });
}

// Phone notifications: council staff and administrators turn them on per device.
const isIOS=()=>/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const pushSupported=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const pushEligible=()=>{const a=window.cloudEnabled&&window.cloudAuth.status();return Boolean(a&&a.signedIn&&(a.isAdmin||a.isStaff));};
function pushSection(){
 if(!pushEligible())return '';
 const a=window.cloudAuth.status(),who=[a.isAdmin?T('push.admin'):'',a.isStaff?T('push.staff'):''].filter(Boolean).join(' ');
 return `<fieldset class="setting"><legend>${esc(T('push.title'))}</legend><p class="hint">${esc(who)}</p><p id="pushStatus" role="status"></p><button type="button" id="pushToggle" class="secondary" hidden></button></fieldset>`;
}
// The worker may still be registering (slow start): don't wait for ever, read it as off.
async function currentPush(){if(!pushSupported())return null;const reg=await Promise.race([navigator.serviceWorker.ready,new Promise(r=>setTimeout(r,4000))]);return reg?reg.pushManager.getSubscription():null;}
async function pushUI(){
 const status=$('#pushStatus'),button=$('#pushToggle');if(!status)return;
 if(!pushSupported()){status.textContent=T(isIOS()?'push.iphone':'push.unsupported');button.hidden=true;return;}
 if(Notification.permission==='denied'){status.textContent=T('push.blocked');button.hidden=true;return;}
 const sub=await currentPush().catch(()=>null);
 status.textContent=T(sub?'push.on':'push.off');button.textContent=T(sub?'push.turnOff':'push.turnOn');button.dataset.on=sub?'1':'';button.hidden=false;
}
async function subscribePush(){
 const key=await window.cloudAuth.pushKey(),reg=await navigator.serviceWorker.ready;
 const raw=atob(key.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((key.length+3)%4));
 const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(raw,c=>c.charCodeAt(0))});
 const j=sub.toJSON();await window.cloudAuth.pushSave(j.endpoint,j.keys.p256dh,j.keys.auth,window.I18N.lang);
 localStorage.removeItem(PUSH_OFF);$('#pushAsk').hidden=true;
}
// On by default for staff and administrators: subscribe at once where the phone
// already allows notifications, otherwise offer them once per launch (browsers
// only ask for permission after a tap). Turning them off in Settings is remembered.
const PUSH_OFF='findmytree-push-off',PUSH_LATER='findmytree-push-later';let pushOffered=false;
function pushAsk(key,canTurnOn){$('#pushAskText').dataset.i18n=key;$('#pushAskText').textContent=T(key);$('#pushAskYes').hidden=!canTurnOn;$('#pushAsk').hidden=false;}
async function pushDefault(){
 if(pushOffered||!window.cloudEnabled||!pushEligible())return;pushOffered=true;
 try{
  if(localStorage.getItem(PUSH_OFF))return;
  const later=sessionStorage.getItem(PUSH_LATER);
  if(!pushSupported()){if(isIOS()&&!later)pushAsk('push.askIphone',false);return;}
  if(Notification.permission==='denied'||await currentPush())return;
  if(Notification.permission==='granted'){await subscribePush();toast(T('push.done'));await pushUI();return;}
  if(!later)pushAsk('push.ask',true);
 }catch{}
}
$('#pushAskYes').onclick=async()=>{
 $('#pushAsk').hidden=true;
 try{if(await Notification.requestPermission()==='granted'){await subscribePush();toast(T('push.done'));}}
 catch(e){toast(/fetch|network|available/i.test(e.message)?T('push.failed'):e.message);}
 finally{await pushUI();}
};
$('#pushAskNo').onclick=()=>{$('#pushAsk').hidden=true;sessionStorage.setItem(PUSH_LATER,'1');};
async function togglePush(){
 const button=$('#pushToggle');button.disabled=true;
 try{
  if(button.dataset.on){await stopPush();localStorage.setItem(PUSH_OFF,'1');toast(T('push.stopped'));}
  else{
   if(await Notification.requestPermission()!=='granted'){await pushUI();return;}
   await subscribePush();toast(T('push.done'));
  }
 }catch(e){toast(/fetch|network|available/i.test(e.message)?T('push.failed'):e.message);}
 finally{button.disabled=false;await pushUI();}
}
// Signing out stops this device's alerts, so a shared phone does not keep them.
// Alerts follow the app language: tell the server when it changes on this phone.
addEventListener('languagechange-app',async()=>{try{if(!window.cloudEnabled||!pushEligible())return;const sub=await currentPush();if(!sub)return;const j=sub.toJSON();await window.cloudAuth.pushSave(j.endpoint,j.keys.p256dh,j.keys.auth,window.I18N.lang);}catch{}});
async function stopPush(){const sub=await currentPush().catch(()=>null);if(!sub)return;try{await window.cloudAuth.pushRemove(sub.endpoint);}catch{}await sub.unsubscribe();}
// Open what a notification points at: ./?report=<id> or ./?feedback=1
async function openFromLink(href){
 const url=new URL(href,location.href),report=url.searchParams.get('report');
 if(report){
  if(!reports.some(r=>r.id===report))await refresh().catch(()=>{});
  if(reports.some(r=>r.id===report)){view='reports';$$('.nav').forEach(n=>n.classList.toggle('active',n.dataset.view==='reports'));render();reportDetail(report);}
  else toast(T('push.missing'));
 }else if(url.searchParams.has('feedback')&&$('#feedbackNavButton'))feedbackInbox();
}
navigator.serviceWorker?.addEventListener('message',e=>{if(e.data?.type==='open')void openFromLink(e.data.url);});
function feedbackForm(){
 if(!window.cloudEnabled){about();return;}
 modal(T('fb.title'),`<form id="feedbackForm"><p class="hint">${esc(T('fb.hint'))}</p><label>${esc(T('fb.message'))}<textarea name="message" required maxlength="2000" placeholder="${esc(T('fb.placeholder'))}"></textarea></label>${window.cloudAuth.status().signedIn?`<p class="hint">${esc(T('fb.signedIn'))}</p>`:`<label>${esc(T('fb.contact'))}<input name="contact" maxlength="200" autocomplete="email"></label>`}<p class="error" role="alert"></p><button class="primary">${esc(T('fb.send'))}</button></form>`);
 $('#feedbackForm').onsubmit=async e=>{e.preventDefault();const f=e.target,b=f.querySelector('button');b.disabled=true;
  try{if(!navigator.onLine)throw Error(T('fb.offline'));await window.cloudAuth.sendFeedback(f.elements.message.value.trim(),(f.elements.contact?.value||'').trim(),view);$('#modal').close();toast(T('fb.thanks'));}
  catch(err){f.querySelector('.error').textContent=/fetch|network/i.test(err.message)?T('fb.offline'):err.message;b.disabled=false;}};
}

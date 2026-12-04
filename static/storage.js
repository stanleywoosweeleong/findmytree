/* GitHub Pages has no server. This explicit local pilot adapter preserves the
   server API contract without claiming shared storage or staff authentication. */
window.localPilot = !(window.FINDMYTREE_CONFIG?.supabaseUrl && window.FINDMYTREE_CONFIG?.publishableKey) && (location.hostname.endsWith('.github.io') || new URLSearchParams(location.search).get('mode') === 'local');
window.localPilotApi = async function(path, data) {
  const key = 'findmytree-pilot-v1';
  const state = JSON.parse(localStorage.getItem(key) || '{"trees":[],"reports":[],"inspections":[]}');
  const now = new Date().toISOString();
  const id = prefix => prefix + '-' + crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase();
  const save = () => {
    try { localStorage.setItem(key, JSON.stringify(state)); }
    catch { throw Error('Browser storage is full or unavailable. Export a backup before removing site data; try a smaller photo.'); }
  };
  if (!data) {
    if (path === 'staff') return {authenticated:true};
    if (path === 'trees') return state.trees;
    if (path === 'reports') return state.reports;
    if (path.startsWith('trees/')) {
      const tree = state.trees.find(t => t.id === path.split('/')[1]);
      if (!tree) throw Error('Tree not found.');
      return {...tree, inspections:state.inspections.filter(i=>i.tree_id===tree.id)};
    }
  }
  if (['trees','reports'].includes(path)) {
    if (data.lat === '' || data.lng === '' || !Number.isFinite(+data.lat) || !Number.isFinite(+data.lng) || Math.abs(+data.lat)>90 || Math.abs(+data.lng)>180) throw Error('Choose valid coordinates.');
    const record = {...data, lat:+data.lat, lng:+data.lng, id:id(path==='trees'?'TR':'RP'), created:now};
    if(path==='reports') record.status='New';
    state[path].unshift(record); save(); return {id:record.id};
  }
  if (path === 'inspections') {
    const tree = state.trees.find(t=>t.id===data.tree_id);
    if(!tree) throw Error('Tree not found.');
    const record = {...data,id:id('IN'),created:now};
    tree.condition=data.condition;state.inspections.unshift(record);save();return {id:record.id};
  }
  if (path === 'report-status') {
    const report=state.reports.find(r=>r.id===data.id);
    if(!report) throw Error('Report not found.');
    report.status=data.status;save();return {id:report.id};
  }
  throw Error('Unsupported local operation.');
};
window.exportPilot = function() {
  const blob=new Blob([localStorage.getItem('findmytree-pilot-v1')||'{"trees":[],"reports":[],"inspections":[]}'],{type:'application/json'});
  const url=URL.createObjectURL(blob), a=document.createElement('a');a.href=url;a.download='findmytree-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};

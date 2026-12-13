import {renderHeatmap} from './heatmap-view.js';
const labels={session_started:'Observed sessions',editor_opened:'Editor opening',setup_outcome:'Editor setup',save_outcome:'Source saving',workspace_outcome:'Document sets',transfer_outcome:'Transfers and recovery',control_used:'Feature use'};
const words={success:'Successful',failure:'Failed',restart:'Restart required',shared:'Matching files',document:'This file only',unknown:'Unknown',updated:'Other files updated',partial:'Partial update',skipped:'Other files not updated',none:'No shared update',structure_differs:'Different table layout or wording',ambiguous:'Repeated matching wording',protected:'Protected content',detached:'Excluded paragraph',line_breaks_differ:'Different line breaks',partial_match:'Some wording did not match',table_review:'Table deletion review',multiple:'Multiple reasons',check:'Computer check',windows:'Windows preparation',distribution:'Editor environment download',provision:'Editor installation',verify:'Editor connection check',create:'Create set',open:'Open set',add_documents:'Add documents',import:'Import',export:'Export document',backup:'Workspace backup',restore:'Restore version',tasks:'Tasks',version_history:'Version history',wording_differences:'Wording differences',under_1s:'Under 1 second','1_5s':'1–5 seconds','5_30s':'5–30 seconds',over_30s:'Over 30 seconds','0':'0','1':'1','2_5':'2–5','6_20':'6–20', '21_plus':'21+'};
const number=value=>typeof value==='number'&&Number.isFinite(value)?value:null;
const count=value=>number(value)===null?'—':value.toLocaleString();
export function metricSummary(metrics,name){
 const rows=metrics.filter(row=>row.name===name);
 if(!rows.length||rows.some(row=>!row.complete))return {events:null,rate:null,sparse:rows.length>0};
 const total=key=>rows.reduce((sum,row)=>sum+(number(row[key])??0),0);
 const denominator=total('denominator');
 return {events:total('events'),rate:denominator?100*total('successes')/denominator:null,sparse:false};
}
export function mountDashboard(document,window,db){
 const $=id=>document.getElementById(id),el=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;return node;};
 let user=null,role=null,epoch=0,reportRequest=0,teamRequest=0,heatRequest=0,change=null,disposed=false;
 let timer,subscription;
 const busy=new WeakSet();
 const notice=(text,error=false)=>{$('notice').textContent=text;$('notice').dataset.kind=error?'error':'info';if($('auth-dialog').open){$('auth-notice').textContent=text;$('auth-notice').dataset.kind=error?'error':'info';}};
 const check=result=>{if(result.error)throw result.error;return result.data;};
 function clearReports(){for(const id of ['kpis','trend','outcomes','breakdowns','downloads','freshness'])$(id).replaceChildren();$('empty-state').hidden=true;}
 function clearHeatmap(){for(const id of ['heatmap-reference','heatmap-cells','heatmap-freshness','heatmap-counts','heatmap-note'])$(id).replaceChildren();$('heatmap').removeAttribute('aria-busy');}
 function deny(message){epoch++;reportRequest++;teamRequest++;heatRequest++;role=null;change=null;clearReports();clearHeatmap();tab('overview');$('heat-version').replaceChildren(new window.Option('All compatible versions',''));$('downloads-updated').textContent='';$('breakdown-limit').hidden=true;$('download-limit').hidden=true;$('version').replaceChildren(new window.Option('All versions',''));$('members').replaceChildren();$('audit').replaceChildren();$('owner-area').hidden=true;$('access-gate').hidden=false;$('access-message').textContent=message;$('role-dialog').close();}
 const denied=error=>error?.code==='42501'||error?.code==='PGRST301'||[401,403].includes(error?.status)||/product owner required/i.test(error?.message||'');
 const safeMessage=error=>/last product owner|confirmed account|role change limit|valid date range|invalid version/i.test(error?.message||'')?error.message:'The request could not finish. Check your connection and try again.';
 const run=fn=>async event=>{
  event?.preventDefault();const target=event?.currentTarget;
  if(target&&busy.has(target))return;
  if(target){busy.add(target);target.setAttribute('aria-busy','true');}
  const button=event?.submitter||(target?.tagName==='BUTTON'?target:null);if(button)button.disabled=true;
  try{await fn(event);}catch(error){if(denied(error)){deny('Your account no longer has product-owner access.');notice('Access was denied. Sign in with an authorised product-owner account.',true);}else notice(safeMessage(error),true);}
  finally{if(button)button.disabled=false;if(target){busy.delete(target);target.removeAttribute('aria-busy');}}
 };
 function row(parent,values){const tr=el('tr','');for(const value of values)tr.append(el('td',String(value)));parent.append(tr);}
 function emptyRow(parent,text,columns){const tr=el('tr',''),td=el('td',text);td.colSpan=columns;tr.append(td);parent.append(tr);}
 const date=value=>value?new Date(value).toLocaleString():'None received';
 function kpi(title,value,detail){const card=el('article','');card.className='kpi';card.append(el('h2',title),el('strong',value),el('p',detail));$('kpis').append(card);}
 function trend(data){
  const parent=$('trend');parent.replaceChildren();
  if(data.series_truncated){parent.append(el('p','Choose a narrower date range or one version to see the complete chart.'));return;}
  const days=new Map();for(const item of data.series.filter(item=>item.name==='save_outcome')){
   const entry=days.get(item.day)||{value:0,sparse:false};entry.sparse ||= !item.complete;entry.value+=number(item.events)??0;days.set(item.day,entry);
  }
  if(!days.size){parent.append(el('p','No finished-day save data is available.'));return;}
  const items=[...days].sort(([a],[b])=>a.localeCompare(b)),max=Math.max(1,...items.map(([,x])=>x.value));
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 760 240');svg.setAttribute('role','img');svg.setAttribute('aria-label','Source save outcomes by UTC day; sparse days omitted');
  const axis=document.createElementNS(ns,'line');axis.setAttribute('x1','30');axis.setAttribute('x2','740');axis.setAttribute('y1','205');axis.setAttribute('y2','205');axis.setAttribute('class','trend-axis');svg.append(axis);
  const width=710/items.length;
  items.forEach(([day,item],i)=>{if(!item.sparse){const bar=document.createElementNS(ns,'rect');const height=180*item.value/max;for(const [key,value]of Object.entries({x:30+i*width+1,y:205-height,width:Math.max(1,width-2),height}))bar.setAttribute(key,String(value));bar.setAttribute('class','trend-bar');const title=document.createElementNS(ns,'title');title.textContent=day+': '+count(item.value)+' save outcomes';bar.append(title);svg.append(bar);}});
  for(const index of [...new Set([0,Math.floor((items.length-1)/2),items.length-1])]){const text=document.createElementNS(ns,'text');text.setAttribute('x',String(30+index*width));text.setAttribute('y','228');text.setAttribute('text-anchor',index===items.length-1?'end':'start');text.textContent=items[index][0];svg.append(text);}
  parent.append(svg);
 }
 function renderReport(data){
  clearReports();const metrics=Array.isArray(data.metrics)?data.metrics:[];
  const sessions=metricSummary(metrics,'session_started'),saves=metricSummary(metrics,'save_outcome'),setup=metricSummary(metrics,'setup_outcome');
  kpi('Observed sessions',count(sessions.events),'Opt-in sessions, not unique users.');
  kpi('Source save success',saves.rate===null?'—':saves.rate.toFixed(1)+'%',saves.sparse?'Hidden: sample contains sparse groups.':'Successful terminal source saves ÷ successful and failed saves.');
  kpi('Setup success',setup.rate===null?'—':setup.rate.toFixed(1)+'%',setup.sparse?'Hidden: sample contains sparse groups.':'Restarts are excluded from this rate.');
  const shared=metrics.filter(item=>item.name==='save_outcome'),sparseShared=shared.some(item=>!item.complete);
  const updated=data.breakdowns.filter(item=>item.name==='save_outcome'&&item.properties?.scope==='shared'&&['updated','partial'].includes(item.properties?.sync)).reduce((sum,item)=>sum+(number(item.events)??0),0);
  kpi('Shared saves with updates',sparseShared||data.breakdowns_truncated?'—':shared.length?count(updated):'—','Includes partial updates; does not mean every file updated.');
  for(const text of ['Last event received: '+date(data.last_received),'Summaries through: '+(data.finalized_through||'Not yet available'),'Database collection: '+(data.collection_enabled?'enabled':'disabled')])$('freshness').append(el('span',text));
  if(!metrics.length){$('empty-state').hidden=false;$('empty-state').textContent=data.last_received?'Events have arrived. Finished-day summaries will appear after cleanup; small samples remain hidden.':'No opted-in production events have been received yet.';}
  const known=new Set(Array.from($('version').options).map(option=>option.value));for(const version of data.versions||[])if(!known.has(version)){const option=el('option',version);option.value=version;$('version').append(option);}
  for(const item of metrics)row($('outcomes'),[item.app_version,labels[item.name]||'Workflow',count(item.successes),count(item.failures),count(item.denominator),item.success_rate===null?'—':Number(item.success_rate).toFixed(1)+'%',item.complete?count(item.session_contributions)+' daily session contributions; each group ≥5':'Sparse: counts and rates hidden']);
  if(!metrics.length)emptyRow($('outcomes'),'No reportable outcomes in this range.',7);
  for(const item of data.breakdowns){const details=Object.entries(item.properties||{}).map(([key,value])=>key==='layout'?null:(key==='updated'||key==='skipped'?key+': ':'')+(words[value]||value)).filter(Boolean).join(' · ');row($('breakdowns'),[item.app_version,labels[item.name]||'Workflow',details,count(item.events),count(item.session_contributions)]);}
  if(!data.breakdowns.length)emptyRow($('breakdowns'),'No breakdown meets the sample requirements.',5);
  $('breakdown-limit').hidden=!data.breakdowns_truncated;
  for(const item of data.downloads)row($('downloads'),[item.day,item.version,count(item.downloads)]);
  if(!data.downloads.length)emptyRow($('downloads'),'No download snapshots in this range.',3);
  $('download-limit').hidden=!data.downloads_truncated;$('downloads-updated').textContent='Last download snapshot: '+date(data.downloads_updated);
  trend(data);
 }
 async function refresh(){
  if(role!=='owner')return;const token=epoch,request=++reportRequest;
  $('overview').setAttribute('aria-busy','true');notice('Loading statistics…');
  try{const data=check(await db.rpc('product_dashboard',{p_start:$('from').value,p_end:$('to').value,p_version:$('version').value||null,p_workflow:$('workflow').value||null}));if(token!==epoch||request!==reportRequest)return;renderReport(data);notice('Showing opted-in production statistics.');}
  finally{if(request===reportRequest)$('overview').removeAttribute('aria-busy');}
 }
 async function staff(){
  if(role!=='owner')return;const token=epoch,request=++teamRequest;
  const data=check(await db.rpc('product_staff'));if(token!==epoch||request!==teamRequest)return;
  $('members').replaceChildren();$('audit').replaceChildren();
  for(const member of data.members)row($('members'),[member.email,member.owner?'Yes':'No',member.support?'Yes':'No']);
  for(const entry of data.audit)$('audit').append(el('li',`${date(entry.created_at)} · ${entry.enabled?'Granted':'Revoked'} ${entry.role==='owner'?'Product owner':'Support staff'} · ${entry.target_email}`));
  if(!data.audit.length)$('audit').append(el('li','No permission changes have been recorded.'));
 }
 async function heatmap(){
  if(role!=='owner')return;const token=epoch,request=++heatRequest;clearHeatmap();$('heatmap').setAttribute('aria-busy','true');notice('Loading heatmap…');
  try{
   const data=check(await db.rpc('product_heatmap',{p_start:$('heat-from').value,p_end:$('heat-to').value,p_screen:$('heat-screen').value,p_layout:$('heat-layout').value,p_size:$('heat-size').value,p_version:$('heat-version').value||null}));
   if(token!==epoch||request!==heatRequest)return;renderHeatmap(document,data);
   $('heatmap-freshness').textContent='Last event: '+date(data.last_received)+' · Summaries through: '+(data.finalized_through||'Not yet available');
   const known=new Set(Array.from($('heat-version').options).map(o=>o.value));for(const v of data.versions||[])if(!known.has(v)){const o=el('option',v);o.value=v;$('heat-version').append(o);}
   notice('Showing approved-control click samples.');
  }finally{if(request===heatRequest)$('heatmap').removeAttribute('aria-busy');}
 }
 async function session(value){
  deny('Sign in with a product-owner account. Support staff cannot access these reports.');const token=epoch;
  user=value?.user||null;$('account').textContent=user?.email||'';$('sign-in').hidden=!!user;$('sign-out').hidden=!user;
  if(!user){notice('Sign in to view the developer dashboard.');return;}
  const access=check(await db.rpc('product_access'));if(token!==epoch)return;role=access;
  if(role!=='owner'){$('access-message').textContent=role==='support'?'You have Support staff access. The developer dashboard is limited to product owners.':'This account does not have product-owner access.';notice('Product-owner access required.');return;}
  $('access-gate').hidden=true;$('owner-area').hidden=false;$('auth-dialog').close();$('password').value='';
  await Promise.all([refresh(),staff()]);
 }
 async function recheck(){if(!user||disposed)return;const token=epoch;const access=check(await db.rpc('product_access'));if(token!==epoch)return;if(access!=='owner'){deny('Your account no longer has product-owner access.');notice('Access was revoked.',true);}}
 function tab(name){for(const id of ['overview','heatmap','team']){$(id).hidden=id!==name;$(id+'-tab').setAttribute('aria-selected',String(id===name));$(id+'-tab').tabIndex=id===name?0:-1;}}
 function openAuth(){$('auth-notice').textContent='';if(!$('auth-dialog').open)$('auth-dialog').showModal();$('email').focus();}
 async function init(){
  const today=new Date().toISOString().slice(0,10),start=new Date();start.setUTCDate(start.getUTCDate()-30);$('from').value=start.toISOString().slice(0,10);$('to').value=today;$('to').max=today;
  $('heat-from').value=$('from').value;$('heat-to').value=today;$('heat-to').max=today;
  $('sign-in').onclick=openAuth;$('auth-close').onclick=()=>{$('password').value='';$('auth-dialog').close();};
  $('auth-dialog').addEventListener('cancel',()=>{$('password').value='';});
  for(const id of ['auth-dialog','role-dialog'])$(id).addEventListener('click',event=>{if(event.target!==$(id))return;const b=$(id).getBoundingClientRect();if(event.clientX<b.left||event.clientX>b.right||event.clientY<b.top||event.clientY>b.bottom){$(id).close();$('password').value='';change=null;}});
  $('google-sign-in').onclick=run(async()=>{check(await db.auth.signInWithOAuth({provider:'google',options:{redirectTo:window.location.origin+window.location.pathname}}));});
  $('login').onsubmit=run(async()=>{try{const result=check(await db.auth.signInWithPassword({email:$('email').value,password:$('password').value}));await session(result.session);}finally{$('password').value='';}});
  $('sign-out').onclick=run(async()=>{check(await db.auth.signOut({scope:'local'}));await session(null);});
  $('filters').onsubmit=run(refresh);$('heat-filters').onsubmit=run(heatmap);
  const tabs=['overview','heatmap','team'];
  const activate=async name=>{tab(name);if(name==='team')await staff();else if(name==='heatmap')await heatmap();};
  for(const name of tabs){$(name+'-tab').onclick=run(()=>activate(name));$(name+'-tab').tabIndex=name==='overview'?0:-1;
   $(name+'-tab').onkeydown=event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const i=event.key==='Home'?0:event.key==='End'?2:(tabs.indexOf(name)+(event.key==='ArrowRight'?1:2))%3;$(tabs[i]+'-tab').focus();void run(()=>activate(tabs[i]))();};}
  for(const id of ['heat-from','heat-to','heat-screen','heat-layout','heat-size','heat-version'])$(id).onchange=()=>{
   if(id==='heat-layout'&&$('heat-layout').value==='compact-v1')$('heat-size').value='compact';
   else if(id==='heat-layout'&&$('heat-size').value==='compact')$('heat-size').value='wide';
   else if(id==='heat-size')$('heat-layout').value=$('heat-size').value==='compact'?'compact-v1':'wide-v1';
   heatRequest++;clearHeatmap();$('heatmap-note').textContent='Refresh to show the selected filters.';
  };
  $('role-form').onsubmit=run(async()=>{
   if(role!=='owner')throw {code:'42501'};if(!$('role-form').reportValidity())return;
   change={p_email:$('role-email').value.trim(),p_role:$('role-name').value,p_enabled:$('role-action').value==='grant'};
   $('role-summary').textContent=(change.p_enabled?'Grant ':'Revoke ')+(change.p_role==='owner'?'Product owner':'Support staff')+' access '+(change.p_enabled?'for ':'from ')+change.p_email+'?';
   $('role-warning').textContent=change.p_role==='owner'?'Product owners can see private reports and change roles. The last owner cannot be removed.':'Support staff can moderate support but cannot view this dashboard or change roles.';
   $('role-dialog').showModal();
  });
  $('role-cancel').onclick=()=>{change=null;$('role-dialog').close();};$('role-dialog').addEventListener('cancel',()=>{change=null;});
  $('role-confirm').onclick=run(async()=>{if(!change||role!=='owner')return;const requested=change,token=epoch;check(await db.rpc('product_set_role',requested));if(token!==epoch)return;change=null;$('role-dialog').close();await recheck();if(role==='owner'){await staff();notice('Permission change saved.');}});
  const listener=(_event,value)=>window.setTimeout(()=>session(value).catch(error=>{deny('Sign in again to check your access.');notice(safeMessage(error),true);}),0);
  subscription=db.auth.onAuthStateChange(listener)?.data?.subscription;
  await session(check(await db.auth.getSession()).session);
  timer=window.setInterval(()=>{void recheck().catch(error=>{if(denied(error)){deny('Your session or owner access has ended.');notice('Sign in again.',true);}});},60000);
  document.addEventListener('visibilitychange',visibility);
 }
 function visibility(){if(document.visibilityState==='visible')void recheck().catch(error=>{if(denied(error))deny('Sign in again to check your access.');});}
 return {init,session,refresh,staff,heatmap,dispose(){disposed=true;epoch++;window.clearInterval(timer);subscription?.unsubscribe();document.removeEventListener('visibilitychange',visibility);}};
}

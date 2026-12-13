import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {mountDashboard,metricSummary} from '../docs/admin/dashboard-app.js';
const html=await readFile('docs/admin/index.html','utf8');
const signedIn={user:{id:'owner',email:'owner@example.test'}};
const report=()=>({metrics:[{name:'save_outcome',app_version:'1.22.0',complete:true,events:20,successes:18,failures:2,denominator:20,success_rate:90}],breakdowns:[],series:[],downloads:[],versions:['1.22.0'],collection_enabled:true});
function fixture(t,{session=null,access='owner',result=report()}={}){
 const dom=new JSDOM(html,{url:'https://example.test/DocSync-Downloads/admin/'}),{window}=dom,document=window.document;
 window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
 window.HTMLDialogElement.prototype.close=function(){this.open=false;};
 const api={access,result,calls:[],hook:null,rpc:async function(name,args){this.calls.push({name,args});if(this.hook){const response=await this.hook(name,args);if(response)return response;}return {data:name==='product_access'?this.access:name==='product_dashboard'?this.result:name==='product_staff'?{members:[{email:'staff@example.test',support:true,owner:false}],audit:[]}:null,error:null};},
 auth:{onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}};},getSession:async()=>({data:{session}}),signOut:async()=>({data:{}}),signInWithPassword:async()=>({data:{session:signedIn}}),signInWithOAuth:async()=>({data:{}})}};
 const app=mountDashboard(document,window,api);t.after(()=>{app.dispose();window.close();});
 return {app,api,window,document,$:id=>document.getElementById(id)};
}
const settle=()=>new Promise(resolve=>setTimeout(resolve,20));
test('guest, user and support sessions never request private reports or team data',async t=>{
 for(const access of ['guest','user','support']){const f=fixture(t,{session:access==='guest'?null:signedIn,access});await f.app.init();assert.equal(f.$('owner-area').hidden,true);assert.ok(!f.api.calls.some(x=>['product_dashboard','product_staff'].includes(x.name)));assert.equal(f.$('kpis').children.length,0);}
});
test('rates use weighted denominators and hide sparse or zero-denominator samples',()=>{
 const rows=[{name:'save',complete:true,events:20,successes:10,denominator:20},{name:'save',complete:true,events:100,successes:100,denominator:100}];
 assert.equal(metricSummary(rows,'save').rate,100*110/120);
 assert.equal(metricSummary([...rows,{name:'save',complete:false}],'save').rate,null);
 assert.equal(metricSummary([{name:'save',complete:true,events:1,successes:0,denominator:0}],'save').rate,null);
});
test('owner loads safe text, filters on the server, and report refresh preserves team data',async t=>{
 const f=fixture(t,{session:signedIn});f.api.hook=name=>name==='product_staff'?{data:{members:[{email:'<img src=x onerror=alert(1)>',owner:true,support:false}],audit:[]}}:null;
 await f.app.init();assert.equal(f.$('owner-area').hidden,false);assert.match(f.$('kpis').textContent,/90.0%/);assert.equal(f.$('members').querySelector('img'),null);assert.match(f.$('members').textContent,/<img/);
 f.$('version').value='1.22.0';await f.app.refresh();assert.equal(f.api.calls.at(-1).args.p_version,'1.22.0');assert.match(f.$('members').textContent,/<img/);
});
test('role changes require confirmation; cancelling does not change authority',async t=>{
 const f=fixture(t,{session:signedIn});await f.app.init();f.$('role-email').value='other@example.test';f.$('role-name').value='owner';
 f.$('role-form').dispatchEvent(new f.window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(f.$('role-dialog').open,true);assert.ok(!f.api.calls.some(x=>x.name==='product_set_role'));
 f.$('role-cancel').click();assert.equal(f.$('role-dialog').open,false);
 f.$('role-form').dispatchEvent(new f.window.Event('submit',{bubbles:true,cancelable:true}));await settle();f.$('role-confirm').click();await settle();assert.deepEqual(f.api.calls.find(x=>x.name==='product_set_role').args,{p_email:'other@example.test',p_role:'owner',p_enabled:true});
});
test('a revoked owner is denied on the same session and cached private data is removed',async t=>{
 const f=fixture(t,{session:signedIn});await f.app.init();f.api.hook=name=>name==='product_dashboard'?{error:{code:'42501',message:'Product owner required'}}:null;
 f.$('filters').dispatchEvent(new f.window.Event('submit',{bubbles:true,cancelable:true}));await settle();assert.equal(f.$('owner-area').hidden,true);assert.equal(f.$('kpis').children.length,0);assert.equal(f.$('members').children.length,0);
});
test('in-flight reports cannot reappear after logout',async t=>{
 const f=fixture(t,{session:signedIn});await f.app.init();let resolve;f.api.hook=name=>name==='product_dashboard'?new Promise(done=>{resolve=done;}):null;
 const pending=f.app.refresh();await f.app.session(null);resolve({data:report()});await pending;assert.equal(f.$('owner-area').hidden,true);assert.equal(f.$('kpis').children.length,0);
});
test('sign-in dialog clears passwords on close and on successful login',async t=>{
 const f=fixture(t);await f.app.init();f.$('sign-in').click();f.$('password').value='synthetic';f.$('auth-close').click();assert.equal(f.$('password').value,'');
 f.$('sign-in').click();f.$('email').value='owner@example.test';f.$('password').value='synthetic';f.$('login').dispatchEvent(new f.window.Event('submit',{cancelable:true}));await settle();assert.equal(f.$('auth-dialog').open,false);assert.equal(f.$('password').value,'');
});
test('heatmaps load only for owners, use explicit filters and clear private cells on logout',async t=>{
 const f=fixture(t,{session:signedIn});f.api.hook=name=>name==='product_heatmap'?{data:{screen:'workspace',layout:'wide-v1',size:'regular',cells:[],versions:[]}}:null;
 await f.app.init();assert.ok(!f.api.calls.some(x=>x.name==='product_heatmap'));f.$('heat-screen').value='workspace';f.$('heat-size').value='regular';f.$('heatmap-tab').click();await settle();
 const call=f.api.calls.find(x=>x.name==='product_heatmap');assert.equal(call.args.p_screen,'workspace');assert.equal(call.args.p_layout,'wide-v1');assert.equal(call.args.p_size,'regular');
 assert.equal(f.$('heatmap').hidden,false);assert.equal(f.$('overview').hidden,true);
 await f.app.session(null);assert.equal(f.$('heatmap-reference').children.length,0);
});
test('a delayed heatmap response cannot restore private data after sign-out',async t=>{
 const f=fixture(t,{session:signedIn});await f.app.init();let resolve;f.api.hook=name=>name==='product_heatmap'?new Promise(done=>{resolve=done;}):null;
 f.$('heatmap-tab').click();await settle();await f.app.session(null);resolve({data:{screen:'home',layout:'wide-v1',size:'wide',cells:[]}});await settle();
 assert.equal(f.$('heatmap-reference').children.length,0);assert.equal(f.$('owner-area').hidden,true);
});

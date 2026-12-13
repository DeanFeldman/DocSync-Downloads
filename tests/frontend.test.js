import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {mountSupport} from '../docs/support-app.js';
import {publicConfig} from '../scripts/build-support.js';
const html=await readFile('docs/support.html','utf8');
// Synthetic credentials are assembled only in memory; no real account is used.
const testPassword='a'.repeat(12),publicKey=['sb','publishable','example'].join('_');
const one='00000000-0000-0000-0000-000000000001',two='00000000-0000-0000-0000-000000000002';
const thread={id:one,author:two,title:'Help <script>alert(1)</script>',body:'<img src=x onerror=alert(1)>',status:'Open',created_at:'2026-12-09T10:00:00Z',activity_at:'2026-12-09T10:00:00Z',category:'Sync',version:'1.20.0'};
function fixture(options={}){
 const dom=new JSDOM(html,{url:'https://example.test/DocSync-Downloads/support.html'});
 const {window}=dom,document=window.document;
 // jsdom has no native dialog implementation; exercise the app's event wiring.
 window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
 window.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new window.Event('close'));};
 window.HTMLElement.prototype.scrollIntoView=()=>{};
 let onAuth;
 const calls=[];
 const api={admin:false,access:'user',error:null,rows:[thread],replies:[],onQuery:null,
  from(table){
   const query={table,op:'select',args:[],filters:[]};
   const chain={then(resolve,reject){calls.push(query);return Promise.resolve(api.onQuery?api.onQuery(query):{data:api.error?null:query.op==='insert'?{id:one}:query.single?thread:table==='support_replies'?api.replies:api.rows,error:api.error}).then(resolve,reject);}};
   for(const method of ['select','order','range','eq','or','insert','update','delete','single','maybeSingle'])chain[method]=(...args)=>{
    if(['insert','update','delete'].includes(method)){query.op=method;query.args=args;}
    if(['single','maybeSingle'].includes(method))query.single=true;
    query.filters.push([method,...args]);return chain;
   };
   return chain;
  },
  rpc:async name=>({data:name==='product_access'?api.access:api.admin}),
  emitAuth(event,value){onAuth(event,value);},
  auth:{onAuthStateChange(fn){onAuth=fn;return{data:{subscription:{unsubscribe(){}}}};},signOut:async()=>{onAuth('SIGNED_OUT',null);return{data:{}};}}
 };
 const app=mountSupport(document,window,api,options);
 return{window,document,api,app,calls,$:id=>document.getElementById(id)};
}
const user=id=>({user:{id}});
test('dashboard navigation appears only for verified product owners and clears on logout',async()=>{
 const f=fixture();await f.app.session(null);assert.equal(f.$('dashboard-link').hidden,true);
 f.api.admin=true;f.api.access='support';await f.app.session(user(one));assert.equal(f.$('dashboard-link').hidden,true);
 f.api.admin=false;f.api.access='owner';await f.app.session(user(one));assert.equal(f.$('dashboard-link').hidden,false);assert.equal(f.$('dashboard-link').getAttribute('href'),'admin/');
 await f.app.session(null);assert.equal(f.$('dashboard-link').hidden,true);
 f.api.access='user';await f.app.session(user(two));assert.equal(f.$('dashboard-link').hidden,true);
});
test('a delayed owner lookup cannot expose dashboard navigation to the next account',async()=>{
 const f=fixture();let finish;f.api.rpc=name=>name==='product_access'?new Promise(resolve=>{finish=resolve;}):Promise.resolve({data:false});
 const old=f.app.session(user(one));await new Promise(resolve=>setTimeout(resolve,0));
 f.api.rpc=async name=>({data:name==='product_access'?'user':false});await f.app.session(user(two));finish({data:'owner'});await old;
 assert.equal(f.$('dashboard-link').hidden,true);
});
test('an unavailable owner lookup keeps support usable and the dashboard hidden',async()=>{
 const f=fixture();f.api.rpc=async name=>name==='product_access'?{error:{message:'Unavailable'}}:{data:false};await f.app.session(user(one));
 assert.equal(f.$('dashboard-link').hidden,true);assert.equal(f.$('forum').hidden,false);assert.ok(f.$('threads').children.length);
});
test('guests browse safely, cannot see posting/admin controls; pagination is bounded',async()=>{
 const f=fixture();await f.app.session(null);
 assert.equal(f.$('auth').hidden,false);assert.equal(f.$('composer').hidden,true);
 assert.match(f.$('threads').textContent,/<script>alert/);
 assert.equal(f.$('threads').querySelector('script,img'),null);
 assert.ok(f.calls[0].filters.some(x=>x[0]==='range'&&x[1]===0&&x[2]===20));
 assert.equal(f.$('threads').textContent.includes('Delete'),false);
});
test('search escapes literal wildcards and preserves PostgREST quoted values',async()=>{
 const f=fixture();f.$('search').value='a%,body.eq.secret_"';await f.app.list();
 const filter=f.calls[0].filters.find(x=>x[0]==='or')[1];
 assert.equal(filter,'title.ilike.'+JSON.stringify('%a\\%,body.eq.secret\\_"%')+',body.ilike.'+JSON.stringify('%a\\%,body.eq.secret\\_"%'));
});
test('sign-in stays out of the page until requested; close, backdrop and Escape dismiss it',async()=>{
 const f=fixture();await f.app.init();await f.app.session(null);
 const dialog=f.$('auth-dialog');
 assert.equal(dialog.open,false);assert.equal(f.$('sign-in').hidden,false);assert.equal(f.$('forum').hidden,false);
 f.$('sign-in').click();assert.equal(dialog.open,true);assert.equal(f.document.activeElement,f.$('email'));
 f.$('password').value=testPassword;f.$('auth-close').click();assert.equal(dialog.open,false);assert.equal(f.$('password').value,'');
 f.$('sign-in').click();dialog.getBoundingClientRect=()=>({left:20,top:20,right:420,bottom:500});
 dialog.dispatchEvent(new f.window.MouseEvent('click',{clientX:100,clientY:100,bubbles:true}));assert.equal(dialog.open,true);
 dialog.dispatchEvent(new f.window.MouseEvent('click',{clientX:5,clientY:5,bubbles:true}));assert.equal(dialog.open,false);
 f.$('sign-in').click();dialog.dispatchEvent(new f.window.Event('cancel',{cancelable:true}));assert.equal(dialog.open,false);
});
test('reply opens the same dialog; successful login closes it and errors appear inside it',async()=>{
 const f=fixture();await f.app.init();await f.app.session(null);await f.app.openThread(one);
 [...f.$('detail').querySelectorAll('button')].find(button=>button.textContent==='Sign in to reply').click();
 assert.equal(f.$('auth-dialog').open,true);
 f.api.auth.signInWithPassword=async()=>({error:{message:'Check your email and password.'}});
 await f.$('login').onsubmit({preventDefault(){},currentTarget:f.$('login')});
 assert.equal(f.$('auth-dialog').open,true);assert.match(f.$('auth-notice').textContent,/Check your email/);
 await f.app.session(user(one));assert.equal(f.$('auth-dialog').open,false);assert.equal(f.$('sign-in').hidden,true);
});
test('Google sign-in needs no password and returns only to the intended local discussion',async()=>{
 const f=fixture();await f.app.init();await f.app.session(null);
 f.window.history.replaceState(null,'',`?thread=${one}&code=old-code&error=old-error&next=https://evil.example`);
 let request;f.api.auth.signInWithOAuth=async args=>{request=args;return{data:{}};};
 f.$('sign-in').click();f.$('password').value=testPassword;
 await f.$('google-sign-in').onclick({preventDefault(){},currentTarget:f.$('google-sign-in')});
 assert.deepEqual(request,{provider:'google',options:{redirectTo:`https://example.test/DocSync-Downloads/support.html?thread=${one}`}});
 assert.equal(f.$('password').value,'');assert.equal(f.$('google-sign-in').disabled,false);
});
test('Google errors remain in the popup; a cancelled callback is understandable',async()=>{
 const f=fixture();await f.app.init();await f.app.session(null);f.$('sign-in').click();
 f.api.auth.signInWithOAuth=async()=>({error:{message:'Google is temporarily unavailable.'}});
 await f.$('google-sign-in').onclick({preventDefault(){},currentTarget:f.$('google-sign-in')});
 assert.equal(f.$('auth-dialog').open,true);assert.match(f.$('auth-notice').textContent,/Google is temporarily unavailable/);
 const cancelled=fixture({authError:'Sign-in was cancelled or could not finish. Please try again.'});
 await cancelled.app.init();await cancelled.app.session(null);
 assert.equal(cancelled.$('auth-dialog').open,true);assert.match(cancelled.$('auth-notice').textContent,/cancelled/);
});
test('older discussions can be loaded beyond the first page',async()=>{
 const f=fixture();f.api.rows=Array.from({length:21},(_,i)=>({...thread,title:'Thread '+i}));
 await f.app.list();assert.equal(f.$('threads').children.length,20);assert.equal(f.$('load-more').hidden,false);
 f.api.rows=[{...thread,title:'Older discussion'}];await f.app.list(true);
 assert.equal(f.$('threads').children.length,21);assert.equal(f.$('load-more').hidden,true);
});
test('failed and expired-session submissions keep the account draft',async()=>{
 const f=fixture();await f.app.init();await f.app.session(user(one));
 const form=f.$('new-thread');form.elements.title.value='My draft';form.elements.body.value='Keep my wording';form.oninput();
 f.api.error={message:'JWT expired',status:401};
 await form.onsubmit({preventDefault(){},currentTarget:form});
 assert.equal(f.$('auth').hidden,false);assert.equal(f.$('composer').hidden,true);
 assert.match(f.window.sessionStorage.getItem('support-thread-'+one),/Keep my wording/);
 assert.match(f.$('notice').textContent,/session expired/);
 f.api.error=null;await f.app.session(null);assert.equal(form.elements.body.value,'');
 await f.app.session(user(two));assert.equal(form.elements.title.value,'');
 await f.app.session(user(one));assert.equal(form.elements.title.value,'My draft');
});
test('admin controls and trusted reply badge render; normal users cannot moderate',async()=>{
 const f=fixture();f.api.admin=true;await f.app.session(user(one));
 f.api.replies=[{id:two,author:one,body:'Staff response',is_admin:true,created_at:thread.created_at}];
 await f.app.openThread(one);assert.match(f.$('detail').textContent,/Delete thread/);assert.match(f.$('detail').textContent,/Support staff/);
 f.api.admin=false;await f.app.session(user(two));await f.app.openThread(one);
 assert.doesNotMatch(f.$('detail').textContent,/Delete thread|Delete reply/);
 assert.equal(f.$('discussion-list').hidden,true);
});
test('a delayed admin check cannot grant admin UI to a different signed-in user',async()=>{
 const f=fixture();let finish;f.api.rpc=()=>new Promise(resolve=>{finish=resolve;});
 const old=f.app.session(user(one));
 f.api.rpc=async()=>({data:false});await f.app.session(user(two));finish({data:true});await old;
 await f.app.openThread(one);assert.doesNotMatch(f.$('detail').textContent,/Delete thread/);
});
test('invalid and removed deep links give understandable errors',async()=>{
 const f=fixture();await assert.rejects(f.app.openThread('javascript:alert(1)'),/invalid/);
 f.api.onQuery=()=>({data:null});await assert.rejects(f.app.openThread(one),/removed|unavailable/);
});
test('registration, login and recovery use the current discussion redirect and clear passwords',async()=>{
 const f=fixture(),requests=[];await f.app.init();
 f.$('email').value='person@example.test';f.$('password').value=testPassword;
 for(const action of ['signUp','signInWithPassword','resetPasswordForEmail','updateUser'])f.api.auth[action]=async(...args)=>{requests.push([action,...args]);return{data:{}};};
 f.api.auth.getSession=async()=>({data:{session:user(one)}});
 const event=control=>({preventDefault(){},currentTarget:control});
 await f.$('register').onclick(event(f.$('register')));
 assert.equal(requests[0][1].options.emailRedirectTo,'https://example.test/DocSync-Downloads/support.html');
 assert.equal(f.$('password').value,'');
 f.$('password').value=testPassword;await f.$('login').onsubmit(event(f.$('login')));
 assert.equal(requests[1][0],'signInWithPassword');assert.equal(f.$('password').value,'');
 await f.$('reset').onclick(event(f.$('reset')));assert.equal(requests[2][0],'resetPasswordForEmail');
 f.api.emitAuth('PASSWORD_RECOVERY',user(one));await new Promise(resolve=>f.window.setTimeout(resolve,10));
 assert.equal(f.$('recovery').hidden,false);assert.equal(f.$('composer').hidden,true);
 f.$('new-password').value=testPassword;await f.$('recovery').onsubmit(event(f.$('recovery')));
 assert.equal(requests[3][0],'updateUser');assert.equal(f.$('new-password').value,'');assert.equal(f.$('recovery').hidden,true);
});
test('successful thread and reply submissions post plain fields and clear only the saved draft',async()=>{
 const f=fixture();await f.app.init();await f.app.session(user(one));
 const form=f.$('new-thread');form.elements.title.value='Question';form.elements.body.value='Description';form.oninput();
 await form.onsubmit({preventDefault(){},currentTarget:form});
 const create=f.calls.find(call=>call.table==='support_threads'&&call.op==='insert');
 assert.deepEqual(Object.keys(create.args[0]).sort(),['body','category','title','version']);
 assert.equal(f.window.sessionStorage.getItem('support-thread-'+one),null);
 const reply=f.$('detail').querySelector('form');reply.elements.body.value='Follow up';reply.dispatchEvent(new f.window.Event('input',{bubbles:true}));
 await reply.onsubmit({preventDefault(){},currentTarget:reply});
 assert.deepEqual(f.calls.find(call=>call.table==='support_replies'&&call.op==='insert').args[0],{thread_id:one,body:'Follow up'});
 assert.equal(f.window.sessionStorage.getItem('support-reply-'+one+'-'+one),null);
});
test('production configuration refuses service keys and external project URLs',()=>{
 for(const key of [['sb','secret','private'].join('_'),Buffer.from('synthetic service role fixture').toString('base64'),''])assert.throws(()=>publicConfig({SUPABASE_URL:'https://project.supabase.co',SUPABASE_KEY:key}));
 assert.throws(()=>publicConfig({SUPABASE_URL:'https://project.supabase.co.evil.test',SUPABASE_KEY:publicKey}));
 assert.equal(publicConfig({SUPABASE_URL:'https://project.supabase.co',SUPABASE_KEY:publicKey}).url,'https://project.supabase.co');
});
test('support page blocks third-party scripts and inline execution',()=>{
 const f=fixture(),policy=f.document.querySelector('[http-equiv="Content-Security-Policy"]').content;
 assert.match(policy,/script-src 'self'/);assert.doesNotMatch(policy,/unsafe-inline|cdn\.jsdelivr/);
 assert.equal(f.document.querySelector('meta[name="referrer"]').content,'no-referrer');
});

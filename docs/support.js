import {SUPABASE_URL,SUPABASE_KEY} from './support-config.js';
const $=id=>document.getElementById(id);
const notice=msg=>$('notice').textContent=msg;
const redirect=()=>location.origin+location.pathname+location.search;
let db,user,admin=false,recovering=false,current=null,epoch=0,listEpoch=0,detailEpoch=0;
const el=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};
const check=r=>{if(r.error)throw r.error;return r.data;};
const run=fn=>async e=>{
 e?.preventDefault();
 const button=e?.submitter||e?.currentTarget;
 if(button?.disabled)return;
 if(button?.tagName==='BUTTON')button.disabled=true;
 try{await fn(e);}catch(err){notice(err.message||'Something went wrong. Please try again.');}
 finally{if(button?.tagName==='BUTTON')button.disabled=false;}
};
function draft(form,key){
 try{const saved=JSON.parse(sessionStorage.getItem(key)||'{}');for(const field of form.elements)if(field.name&&saved[field.name]!=null)field.value=saved[field.name];}catch{}
 form.addEventListener('input',()=>{try{sessionStorage.setItem(key,JSON.stringify(Object.fromEntries(new FormData(form))));}catch{}});
}
function clearDraft(form,key){form.reset();try{sessionStorage.removeItem(key);}catch{}}
function author(id){return id===user?.id?'You':'User '+id.slice(0,8);}
function post(title,body,meta){
 const card=el('article','');card.className='support-post';
 const metadata=el('p',meta);metadata.className='post-meta';card.append(el('h3',title),metadata,el('p',body));return card;
}
function button(label,fn){const b=el('button',label);b.type='button';b.onclick=run(fn);return b;}
async function list(){
 const token=epoch,request=++listEpoch;
 $('threads').setAttribute('aria-busy','true');
 let q=db.from('support_threads').select('*').order($('order').value,{ascending:false}).limit(100);
 if(user&&$('mine').checked)q=q.eq('author',user.id);
 if($('filter').value!=='All')q=q.eq('status',$('filter').value);
 const term=$('search').value.trim();
 if(term)q=q.or('title.ilike.'+JSON.stringify('%'+term+'%')+',body.ilike.'+JSON.stringify('%'+term+'%'));
 let rows;try{rows=check(await q);}finally{if(request===listEpoch)$('threads').removeAttribute('aria-busy');}if(token!==epoch||request!==listEpoch)return;
 $('threads').replaceChildren();
 for(const t of rows){
  const card=post(t.title,t.body.slice(0,180),t.status+' · '+author(t.author)+' · '+new Date(t.created_at).toLocaleString());
  const status=el('span',t.status);status.className='support-status';card.prepend(status);card.append(button('View thread',()=>openThread(t.id,true)));$('threads').append(card);
 }
 if(!rows.length)$('threads').append(el('p','No matching threads.'));
 if(rows.length===100)$('threads').append(el('p','Showing the first 100 results. Narrow your search to find older threads.'));
}
async function openThread(id,focus=false){
 const token=epoch,request=++detailEpoch;
 const t=check(await db.from('support_threads').select('*').eq('id',id).single());
 const replies=check(await db.from('support_replies').select('*').eq('thread_id',id).order('created_at'));
 if(token!==epoch||request!==detailEpoch)return;
 current=id;const url=new URL(location.href);url.searchParams.set('thread',id);history.replaceState(null,'',url);
 const detail=$('detail');detail.hidden=false;detail.replaceChildren(el('h2',t.title),post(t.status,t.body,author(t.author)+' · '+new Date(t.created_at).toLocaleString()+' · '+t.category+' · '+(t.version||'Version not specified')));
 detail.prepend(button('Back to discussions',()=>{detailEpoch++;detail.hidden=true;current=null;const url=new URL(location.href);url.searchParams.delete('thread');history.replaceState(null,'',url);$('search').focus();}));
 if(focus){detail.tabIndex=-1;detail.focus();detail.scrollIntoView({block:'start'});}
 if(admin){
  for(const status of ['Open','Answered','Resolved'])detail.append(button(status,async()=>{check(await db.from('support_threads').update({status}).eq('id',id));await openThread(id);await list();}));
  detail.append(button('Delete thread',async()=>{if(!confirm('Delete this thread and all replies?'))return;check(await db.from('support_threads').delete().eq('id',id));detail.hidden=true;current=null;const url=new URL(location.href);url.searchParams.delete('thread');history.replaceState(null,'',url);await list();}));
 }
 for(const r of replies){
  const card=post(author(r.author)+(r.is_admin?' · Administrator':''),r.body,new Date(r.created_at).toLocaleString());
  if(admin)card.append(button('Delete reply',async()=>{if(confirm('Delete this reply?')){check(await db.from('support_replies').delete().eq('id',r.id));await openThread(id);}}));
  detail.append(card);
 }
 if(t.status==='Resolved')detail.append(el('p','This discussion is resolved. An administrator can reopen it if needed.'));
 if(!user&&t.status!=='Resolved')detail.append(el('p','Sign in above to reply to this discussion.'));
 if(user&&t.status!=='Resolved'){
  const form=el('form',''),label=el('label','Reply'),area=el('textarea',''),submit=el('button','Post reply');
  area.name='body';area.required=true;area.maxLength=10000;label.append(area);form.append(label,submit);
  const key='support-reply-'+user.id+'-'+id;draft(form,key);
  form.onsubmit=run(async()=>{check(await db.from('support_replies').insert({thread_id:id,body:area.value.trim()}));clearDraft(form,key);notice('Reply posted.');await openThread(id);await list();});
  detail.append(form);
 }
}
async function session(s){
 const token=++epoch;user=s?.user;admin=false;
 if(!user)recovering=false;
 $('auth').hidden=!!user||recovering;$('forum').hidden=true;$('recovery').hidden=!recovering;
 $('detail').hidden=true;$('detail').replaceChildren();$('threads').replaceChildren();
 if(recovering){notice('Choose a new password.');return;}
 $('composer').hidden=!user;$('logout').hidden=!user;$('mine-label').hidden=!user;
 if(!user){$('forum').hidden=false;notice('Browse public discussions or sign in to post.');await list();const id=new URL(location.href).searchParams.get('thread');if(id)await openThread(id);return;}
 admin=check(await db.rpc('support_is_admin'));if(token!==epoch)return;
 $('forum').hidden=false;notice(admin?'Signed in as administrator.':'Signed in.');
 const form=$('new-thread');form.reset();
 const key='support-thread-'+user.id;
 try{const saved=JSON.parse(sessionStorage.getItem(key)||'{}');for(const field of form.elements)if(field.name&&saved[field.name]!=null)field.value=saved[field.name];}catch{}
 await list();const id=new URL(location.href).searchParams.get('thread');if(id)await openThread(id);
}
async function init(){
 if(!SUPABASE_URL||!SUPABASE_KEY){notice('Our support forum is currently in development. Please check back soon.');return;}
 const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm');
 db=createClient(SUPABASE_URL,SUPABASE_KEY);
 $('login').onsubmit=run(async()=>{check(await db.auth.signInWithPassword({email:$('email').value,password:$('password').value}));$('password').value='';});
 $('register').onclick=run(async()=>{if(!$('login').reportValidity())return;check(await db.auth.signUp({email:$('email').value,password:$('password').value,options:{emailRedirectTo:redirect()}}));$('password').value='';notice('Check your email to confirm your account.');});
 $('reset').onclick=run(async()=>{if(!$('email').reportValidity()||!$('email').value)return notice('Enter your email address.');check(await db.auth.resetPasswordForEmail($('email').value,{redirectTo:redirect()}));notice('If the account exists, a recovery email will be sent.');});
 $('recovery').onsubmit=run(async()=>{check(await db.auth.updateUser({password:$('new-password').value}));$('new-password').value='';recovering=false;await session(check(await db.auth.getSession()).session);});
 $('logout').onclick=run(async()=>{check(await db.auth.signOut());});
 const form=$('new-thread');
 form.oninput=()=>{if(user)try{sessionStorage.setItem('support-thread-'+user.id,JSON.stringify(Object.fromEntries(new FormData(form))));}catch{}};
 form.onsubmit=run(async()=>{const values=Object.fromEntries(new FormData(form));values.title=values.title.trim();values.body=values.body.trim();if(!values.title||!values.body)throw Error('Enter a title and description.');const t=check(await db.from('support_threads').insert(values).select('id').single());clearDraft(form,'support-thread-'+user.id);notice('Thread created.');await list();await openThread(t.id,true);});
 $('refresh').onclick=run(list);$('search').onchange=run(list);$('filter').onchange=run(list);$('order').onchange=run(list);$('mine').onchange=run(list);
 db.auth.onAuthStateChange((event,s)=>{if(event==='PASSWORD_RECOVERY')recovering=true;if(event==='SIGNED_IN'&&user?.id===s?.user?.id&&!recovering)return;if(['INITIAL_SESSION','SIGNED_IN','SIGNED_OUT','PASSWORD_RECOVERY'].includes(event))setTimeout(()=>session(s).catch(err=>notice(err.message)),0);});
}
init().catch(err=>notice('Support unavailable: '+err.message));

export function mountSupport(document,window,db,{authError=''}={}) {
const {location,history,sessionStorage}=window;
const $=id=>document.getElementById(id);
const notice=(msg,error=false)=>{
 $('notice').textContent=msg;$('notice').dataset.kind=error?'error':'info';
 if($('auth-dialog').open){$('auth-notice').hidden=false;$('auth-notice').textContent=msg;$('auth-notice').dataset.kind=error?'error':'info';}
};
const redirect=()=>{
 const url=new URL(location.origin+location.pathname);
 const thread=new URL(location.href).searchParams.get('thread');
 if(thread&&/^[0-9a-f-]{36}$/i.test(thread))url.searchParams.set('thread',thread);
 return url.href;
};
let user,admin=false,recovering=false,current=null,epoch=0,listEpoch=0,detailEpoch=0,offset=0;
const pageSize=20;
const pending=new WeakSet();
function openAuth(){
 $('auth-title').textContent=recovering?'Reset your password':'Sign in to DocSync';
 $('auth-notice').hidden=true;
 if(!$('auth-dialog').open)$('auth-dialog').showModal();
 $(recovering?'new-password':'email').focus();
}
function closeAuth(){
 $('password').value='';$('new-password').value='';
 $('auth-dialog').close();
}
const el=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};
const check=r=>{if(r.error)throw r.error;return r.data;};
const run=fn=>async e=>{
 e?.preventDefault();
 const button=e?.submitter||e?.currentTarget;
 const target=e?.currentTarget;
 if(target&&pending.has(target))return;
 if(button?.disabled)return;
 if(target){pending.add(target);target.setAttribute('aria-busy','true');}
 if(button?.tagName==='BUTTON')button.disabled=true;
 try{await fn(e);}catch(err){
  if(err.status===401||err.code==='PGRST301'){
   await session(null).catch(()=>{});
   openAuth();
   notice('Your session expired. Sign in again. Your draft is kept in this tab.',true);
  }else notice(/fetch|network/i.test(err.message)?'Could not connect. Check your connection and try again. Your draft is kept.':err.message||'Something went wrong. Please try again.',true);
 }
 finally{if(button?.tagName==='BUTTON')button.disabled=false;if(target){pending.delete(target);target.removeAttribute('aria-busy');}}
};
function draft(form,key){
 try{const saved=JSON.parse(sessionStorage.getItem(key)||'{}');for(const field of form.elements)if(field.name&&saved[field.name]!=null)field.value=saved[field.name];}catch{}
 form.addEventListener('input',()=>{try{sessionStorage.setItem(key,JSON.stringify(Object.fromEntries(new window.FormData(form))));}catch{}});
}
function clearDraft(form,key){form.reset();try{sessionStorage.removeItem(key);}catch{}}
function author(id){return id===user?.id?'You':'User '+id.slice(0,8);}
function post(title,body,meta){
 const card=el('article','');card.className='support-post';
 const metadata=el('p',meta);metadata.className='post-meta';card.append(el('h3',title),metadata,el('p',body));return card;
}
function button(label,fn){const b=el('button',label);b.type='button';b.onclick=run(fn);return b;}
async function list(append=false){
 const token=epoch,request=++listEpoch;
 $('threads').setAttribute('aria-busy','true');
 const start=append?offset:0;
 let q=db.from('support_threads').select('*').order($('order').value==='created_at'?'created_at':'activity_at',{ascending:false}).order('id',{ascending:false}).range(start,start+pageSize);
 if(user&&$('mine').checked)q=q.eq('author',user.id);
 if($('filter').value!=='All')q=q.eq('status',$('filter').value);
 const term=$('search').value.trim().slice(0,160);
 const pattern=JSON.stringify('%'+term.replace(/[\\%_]/g,'\\$&')+'%');
 if(term)q=q.or('title.ilike.'+pattern+',body.ilike.'+pattern);
 let rows;try{rows=check(await q);}finally{if(request===listEpoch)$('threads').removeAttribute('aria-busy');}if(token!==epoch||request!==listEpoch)return;
 if(!append)$('threads').replaceChildren();
 for(const t of rows.slice(0,pageSize)){
  const card=post(t.title,t.body.slice(0,180),t.status+' · '+author(t.author)+' · '+new Date(t.created_at).toLocaleString());
  const status=el('span',t.status);status.className='support-status';card.prepend(status);card.append(button('View thread',()=>openThread(t.id,true)));$('threads').append(card);
 }
 if(!rows.length&&!append)$('threads').append(el('p',term||$('filter').value!=='All'||(user&&$('mine').checked)?'No discussions match these filters.':'No discussions yet. Read the example Q&As below or ask a question.'));
 offset=start+Math.min(pageSize,rows.length);$('load-more').hidden=rows.length<=pageSize;
}
async function openThread(id,focus=false){
 if(!/^[0-9a-f-]{36}$/i.test(id))throw Error('This discussion link is invalid. Browse discussions below.');
 const token=epoch,request=++detailEpoch;
 const t=check(await db.from('support_threads').select('*').eq('id',id).maybeSingle());
 if(!t)throw Error('This discussion was removed or is no longer available.');
 const replies=check(await db.from('support_replies').select('*').eq('thread_id',id).order('created_at').order('id'));
 if(token!==epoch||request!==detailEpoch)return;
 current=id;const url=new URL(location.href);url.searchParams.set('thread',id);history.replaceState(null,'',url);
 const detail=$('detail');detail.hidden=false;detail.replaceChildren(el('h2',t.title),post(t.status,t.body,author(t.author)+' · '+new Date(t.created_at).toLocaleString()+' · '+t.category+' · '+(t.version||'Version not specified')));
 $('discussion-list').hidden=true;
 detail.prepend(button('Back to discussions',()=>{detailEpoch++;detail.hidden=true;detail.replaceChildren();$('discussion-list').hidden=false;current=null;const url=new URL(location.href);url.searchParams.delete('thread');history.replaceState(null,'',url);$('search').focus();}));
 if(focus){detail.tabIndex=-1;detail.focus();detail.scrollIntoView({block:'start'});}
 if(admin){
  for(const status of ['Open','Answered','Resolved'])detail.append(button(status,async()=>{check(await db.from('support_threads').update({status}).eq('id',id));await openThread(id);await list();}));
  detail.append(button('Delete thread',async()=>{if(!window.confirm('Permanently delete this thread and all replies?'))return;check(await db.from('support_threads').delete().eq('id',id));detail.hidden=true;detail.replaceChildren();$('discussion-list').hidden=false;current=null;const url=new URL(location.href);url.searchParams.delete('thread');history.replaceState(null,'',url);await list();}));
 }
 for(const r of replies){
  const card=post(author(r.author)+(r.is_admin?' · Support staff':''),r.body,new Date(r.created_at).toLocaleString());
  if(admin)card.append(button('Delete reply',async()=>{if(window.confirm('Permanently delete this reply?')){check(await db.from('support_replies').delete().eq('id',r.id));await openThread(id);}}));
  detail.append(card);
 }
 if(t.status==='Resolved')detail.append(el('p','This discussion is resolved. Support staff can reopen it if needed.'));
 if(!user&&t.status!=='Resolved')detail.append(button('Sign in to reply',openAuth));
 if(user&&t.status!=='Resolved'){
  const form=el('form',''),label=el('label','Reply'),area=el('textarea',''),submit=el('button','Post reply');
  area.name='body';area.required=true;area.maxLength=10000;label.append(area);form.append(label,submit);
  const key='support-reply-'+user.id+'-'+id;draft(form,key);
  form.onsubmit=run(async()=>{const token=epoch;if(!user||recovering)throw Error('Sign in before posting. Your draft is kept.');if(!area.value.trim())throw Error('Enter a reply.');check(await db.from('support_replies').insert({thread_id:id,body:area.value.trim()}));if(token!==epoch)return;clearDraft(form,key);notice('Reply posted.');await openThread(id);await list();});
  detail.append(form);
 }
}
async function session(s){
 const token=++epoch;user=s?.user;admin=false;listEpoch++;detailEpoch++;
 $('dashboard-link').hidden=true;
 if(!user)recovering=false;
 $('auth').hidden=!!user||recovering;$('forum').hidden=true;$('recovery').hidden=!recovering;$('sign-in').hidden=!!user||recovering;
 if(user&&!recovering)closeAuth();
 $('detail').hidden=true;$('detail').replaceChildren();$('threads').replaceChildren();$('discussion-list').hidden=false;$('new-thread').reset();$('password').value='';
 if(recovering){$('composer').hidden=true;$('logout').hidden=false;$('forum').hidden=false;openAuth();notice('Choose a new password.');await list();return;}
 $('composer').hidden=!user;$('logout').hidden=!user;$('mine-label').hidden=!user;
 if(!user){$('mine').checked=false;$('forum').hidden=false;notice('Browse public discussions or sign in to post.');if(authError){openAuth();notice(authError,true);authError='';}await list();if(token!==epoch)return;const id=new URL(location.href).searchParams.get('thread');if(id)await openThread(id);return;}
 const isAdmin=check(await db.rpc('support_is_admin'));if(token!==epoch)return;admin=isAdmin;
 const ownerLookup=(async()=>{try{const access=check(await db.rpc('product_access'));if(token===epoch)$('dashboard-link').hidden=access!=='owner';}catch{if(token===epoch)$('dashboard-link').hidden=true;}})();
 $('forum').hidden=false;notice(admin?'Signed in as support staff.':'Signed in.');
 const form=$('new-thread');form.reset();
 const key='support-thread-'+user.id;
 try{const saved=JSON.parse(sessionStorage.getItem(key)||'{}');for(const field of form.elements)if(field.name&&saved[field.name]!=null)field.value=saved[field.name];}catch{}
 await Promise.all([list(),ownerLookup]);if(token!==epoch)return;const id=new URL(location.href).searchParams.get('thread');if(id)await openThread(id);
}
async function init(){
 $('google-sign-in').onclick=run(async()=>{
  $('password').value='';
  check(await db.auth.signInWithOAuth({provider:'google',options:{redirectTo:redirect()}}));
 });
 $('sign-in').onclick=openAuth;
 $('auth-close').onclick=closeAuth;
 $('auth-dialog').addEventListener('cancel',event=>{event.preventDefault();closeAuth();});
 $('auth-dialog').addEventListener('close',()=>{$('password').value='';$('new-password').value='';});
 $('auth-dialog').addEventListener('click',event=>{
  if(event.target!==$('auth-dialog'))return;
  const bounds=$('auth-dialog').getBoundingClientRect();
  if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)closeAuth();
 });
 $('login').onsubmit=run(async()=>{check(await db.auth.signInWithPassword({email:$('email').value,password:$('password').value}));$('password').value='';});
 $('register').onclick=run(async()=>{if(!$('login').reportValidity())return;check(await db.auth.signUp({email:$('email').value,password:$('password').value,options:{emailRedirectTo:redirect()}}));$('password').value='';notice('Check your email to confirm your account.');});
 $('reset').onclick=run(async()=>{if(!$('email').reportValidity()||!$('email').value)return notice('Enter your email address.');check(await db.auth.resetPasswordForEmail($('email').value,{redirectTo:redirect()}));notice('If the account exists, a recovery email will be sent.');});
 $('recovery').onsubmit=run(async()=>{check(await db.auth.updateUser({password:$('new-password').value}));$('new-password').value='';recovering=false;await session(check(await db.auth.getSession()).session);});
 $('logout').onclick=run(async()=>{check(await db.auth.signOut({scope:'local'}));});
 const form=$('new-thread');
 form.oninput=()=>{if(user)try{sessionStorage.setItem('support-thread-'+user.id,JSON.stringify(Object.fromEntries(new window.FormData(form))));}catch{}};
 form.onsubmit=run(async()=>{const token=epoch;if(!user||recovering)throw Error('Sign in before posting. Your draft is kept.');const key='support-thread-'+user.id;const values=Object.fromEntries(new window.FormData(form));values.title=values.title.trim();values.body=values.body.trim();if(!values.title||!values.body)throw Error('Enter a title and description.');const t=check(await db.from('support_threads').insert(values).select('id').single());if(token!==epoch)return;clearDraft(form,key);notice('Thread created.');await list();await openThread(t.id,true);});
 $('refresh').onclick=run(()=>list());$('load-more').onclick=run(()=>list(true));$('search').onchange=run(()=>list());$('filter').onchange=run(()=>list());$('order').onchange=run(()=>list());$('mine').onchange=run(()=>list());
 db.auth.onAuthStateChange((event,s)=>{if(event==='PASSWORD_RECOVERY')recovering=true;if(['SIGNED_IN','TOKEN_REFRESHED'].includes(event)&&user?.id===s?.user?.id&&!recovering)return;if(['INITIAL_SESSION','SIGNED_IN','SIGNED_OUT','PASSWORD_RECOVERY','TOKEN_REFRESHED'].includes(event))window.setTimeout(()=>session(s).catch(err=>notice(err.message,true)),0);});
}
return {init,session,list,openThread};

}

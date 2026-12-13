import {SUPABASE_URL,SUPABASE_KEY} from './support-config.js';
import {mountSupport} from './support-app.js';
import {websiteAuthOptions} from './website-auth.js';
async function start() {
 if(!SUPABASE_URL||!SUPABASE_KEY) throw Error('Support is not connected yet.');
 const {createClient}=await import('./vendor/supabase.js');
 const callback=new URL(window.location.href),fragment=new URLSearchParams(callback.hash.slice(1));
 const authError=callback.searchParams.has('error')||fragment.has('error')?'Sign-in was cancelled or could not finish. Please try again.':'';
 if(authError){
  for(const field of ['error','error_code','error_description'])callback.searchParams.delete(field);
  callback.hash='';window.history.replaceState(null,'',callback);
 }
 const db=createClient(SUPABASE_URL,SUPABASE_KEY,{auth:websiteAuthOptions});
 await mountSupport(document,window,db,{authError}).init();
}
start().catch(()=>{
 const notice=document.getElementById('notice');
 notice.textContent='Support is temporarily unavailable. Please try again later or check the setup and troubleshooting guide below.';
 notice.dataset.kind='error';
});

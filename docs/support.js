import {SUPABASE_URL,SUPABASE_KEY} from './support-config.js';
import {mountSupport} from './support-app.js';
async function start() {
 if(!SUPABASE_URL||!SUPABASE_KEY) throw Error('Support is not connected yet.');
 const {createClient}=await import('./vendor/supabase.js');
 const db=createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{flowType:'pkce',storageKey:'docsync-support-auth'}});
 await mountSupport(document,window,db).init();
}
start().catch(()=>{
 const notice=document.getElementById('notice');
 notice.textContent='Support is temporarily unavailable. Please try again later or use the existing support form below.';
 notice.dataset.kind='error';
});

import {SUPABASE_URL,SUPABASE_KEY} from '../support-config.js';
import {mountDashboard} from './dashboard-app.js';
import {websiteAuthOptions} from '../website-auth.js';
async function start(){
 if(!SUPABASE_URL||!SUPABASE_KEY)throw Error('Dashboard not configured');
 const callback=new URL(window.location.href),fragment=new URLSearchParams(callback.hash.slice(1));
 const failed=callback.searchParams.has('error')||fragment.has('error');
 if(failed)window.history.replaceState(null,'',window.location.pathname);
 const {createClient}=await import('../vendor/supabase.js');
 const db=createClient(SUPABASE_URL,SUPABASE_KEY,{auth:websiteAuthOptions});
 await mountDashboard(document,window,db).init();
 if(failed){document.getElementById('notice').textContent='Sign-in was cancelled or could not finish. Please try again.';document.getElementById('notice').dataset.kind='error';}
}
start().catch(()=>{document.getElementById('notice').textContent='The dashboard is unavailable. Try again later.';document.getElementById('notice').dataset.kind='error';});

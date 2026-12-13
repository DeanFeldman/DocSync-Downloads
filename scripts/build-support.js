import {build} from 'esbuild';
import {readFile,writeFile,mkdir} from 'node:fs/promises';

export function publicConfig(env) {
  const url=(env.SUPABASE_URL||'').trim(),key=(env.SUPABASE_KEY||'').trim();
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url))throw Error('Missing or invalid Supabase project URL');
  if(!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))throw Error('Only a public Supabase publishable key may be deployed');
  return {url,key};
}
export async function buildSupport(env=process.env) {
  await mkdir('docs/vendor',{recursive:true});
  await build({stdin:{contents:"export {createClient} from '@supabase/supabase-js'",resolveDir:process.cwd()},bundle:true,minify:true,format:'esm',platform:'browser',target:'es2022',outfile:'docs/vendor/supabase.js',legalComments:'eof'});
  // Production must have valid configuration. Local preview can stay disconnected.
  if(env.SUPABASE_URL||env.SUPABASE_KEY||env.CI) {
    const {url,key}=publicConfig(env);
    await writeFile('docs/support-config.js',`export const SUPABASE_URL=${JSON.stringify(url)};\nexport const SUPABASE_KEY=${JSON.stringify(key)};\n`);
    const html=await readFile('docs/support.html','utf8');
    await writeFile('docs/support.html',html.replace(/connect-src 'self' https:\/\/(?:\*|[a-z0-9-]+)\.supabase\.co/,`connect-src 'self' ${url}`));
    const admin=await readFile('docs/admin/index.html','utf8');
    await writeFile('docs/admin/index.html',admin.replace(/connect-src 'self' https:\/\/(?:\*|[a-z0-9-]+)\.supabase\.co/,`connect-src 'self' ${url}`));
  }
}
if(process.argv[1]&&new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1')===process.argv[1].replaceAll('\\','/'))await buildSupport();

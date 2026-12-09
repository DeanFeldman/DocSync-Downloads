import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
let db;
const first='00000000-0000-0000-0000-000000000001',second='00000000-0000-0000-0000-000000000002',admin='00000000-0000-0000-0000-000000000003',unconfirmed='00000000-0000-0000-0000-000000000004';
before(async()=>{
 db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create schema auth;
 create table auth.users(id uuid primary key,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema public,auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;`);
 await db.exec(await readFile('supabase/support.sql','utf8'));
 await db.exec(await readFile('supabase/support-hardening.sql','utf8'));
 await db.exec(await readFile('supabase/support-hardening.sql','utf8')); // Repeatable migration.
 for(const id of [first,second,admin,unconfirmed])await db.query('insert into auth.users values($1,$2)',[id,id===unconfirmed?null:new Date().toISOString()]);
 await db.query('insert into public.support_admins values($1)',[admin]);
});
after(async()=>{await db.close();});
async function as(id,sql,params=[]){
 await db.exec('begin');
 try{
  await db.query("select set_config('request.jwt.claim.sub',$1,true)",[id||'']);
  await db.exec('set local role '+(id?'authenticated':'anon'));
  const result=await db.query(sql,params);await db.exec('commit');return result;
 }catch(error){await db.exec('rollback');throw error;}
}
let thread;
test('confirmed users post; guests can read but cannot write or access admin membership',async()=>{
 thread=(await as(first,"insert into support_threads(title,body) values('Help','Test support request') returning id")).rows[0].id;
 assert.equal((await as(null,'select id from support_threads')).rows.length,1);
 await assert.rejects(as(null,"insert into support_threads(title,body) values('Bad','Bad')"),/permission denied/i);
 for(const id of [null,first])await assert.rejects(as(id,'select * from support_admins'),/permission denied/i);
 await assert.rejects(as(first,'insert into support_admins values($1)',[first]),/permission denied/i);
 await assert.rejects(as(unconfirmed,"insert into support_threads(title,body) values('Bad','Unconfirmed')"),/Confirm your email/);
});
test('authors cannot forge identity, dates, status, admin badges or edit another post',async()=>{
 for(const [column,value] of [['author',second],['created_at','2000-01-01'],['status','Resolved']])
  await assert.rejects(as(first,`insert into support_threads(title,body,${column}) values('Bad','Bad',$1)`,[value]),/permission denied/i);
 await assert.rejects(as(second,"update support_threads set body='hijacked' where id=$1",[thread]),/permission denied/i);
 assert.equal((await as(second,"update support_threads set status='Resolved' where id=$1 returning id",[thread])).rows.length,0);
 assert.equal((await as(first,'delete from support_threads where id=$1 returning id',[thread])).rows.length,0);
 await assert.rejects(as(first,'insert into support_replies(thread_id,body,is_admin) values($1,$2,true)',[thread,'Fake admin']),/permission denied/i);
 assert.equal((await as(first,'select support_is_admin() as admin')).rows[0].admin,false);
 assert.equal((await as(admin,'select support_is_admin() as admin')).rows[0].admin,true);
});
test('server badges, unanswered status, resolution, reopening and moderation work',async()=>{
 const reply=(await as(admin,'insert into support_replies(thread_id,body) values($1,$2) returning id,is_admin',[thread,'Administrator response'])).rows[0];
 assert.equal(reply.is_admin,true);
 assert.equal((await as(first,'select status from support_threads where id=$1',[thread])).rows[0].status,'Answered');
 await as(second,'insert into support_replies(thread_id,body) values($1,$2)',[thread,'Follow up']);
 assert.equal((await as(first,'select status from support_threads where id=$1',[thread])).rows[0].status,'Open');
 await as(admin,"update support_threads set status='Resolved' where id=$1",[thread]);
 await assert.rejects(as(first,'insert into support_replies(thread_id,body) values($1,$2)',[thread,'Closed reply']),/Thread is closed/);
 await as(admin,"update support_threads set status='Open' where id=$1",[thread]);
 assert.equal((await as(second,'delete from support_replies where id=$1 returning id',[reply.id])).rows.length,0);
 assert.equal((await as(admin,'delete from support_replies where id=$1 returning id',[reply.id])).rows.length,1);
});
test('posting limits apply at the database boundary',async()=>{
 for(let i=1;i<5;i++)await as(first,'insert into support_threads(title,body) values($1,$2)',['Question '+i,'Body']);
 await assert.rejects(as(first,"insert into support_threads(title,body) values('Excess','Body')"),/Thread limit reached/);
 for(let i=0;i<5;i++)await as(first,'insert into support_replies(thread_id,body) values($1,$2)',[thread,'Reply '+i]);
 await assert.rejects(as(first,'insert into support_replies(thread_id,body) values($1,$2)',[thread,'Excess']),/Reply limit reached/);
});
test('an isolated database snapshot restores authors, replies, roles and access restrictions',async()=>{
 const snapshot=await db.dumpDataDir();
 const restored=new PGlite({loadDataDir:snapshot});
 try{
  assert.deepEqual((await restored.query('select id,author,title,status from support_threads order by id')).rows,(await db.query('select id,author,title,status from support_threads order by id')).rows);
  assert.deepEqual((await restored.query('select id,thread_id,author,is_admin from support_replies order by id')).rows,(await db.query('select id,thread_id,author,is_admin from support_replies order by id')).rows);
  assert.equal((await restored.query('select count(*) as count from support_admins')).rows[0].count,1);
  assert.equal((await restored.query("select has_table_privilege('anon','support_threads','INSERT') as allowed")).rows[0].allowed,false);
 }finally{await restored.close();}
});
test('deleting an Auth account cascades to its posts; admin privileges can be revoked',async()=>{
 const other=(await as(second,"insert into support_threads(title,body) values('Second author','Body') returning id")).rows[0].id;
 await db.query('delete from auth.users where id=$1',[second]);
 assert.equal((await as(null,'select id from support_threads where id=$1',[other])).rows.length,0);
 await db.query('delete from support_admins where user_id=$1',[admin]);
 assert.equal((await as(admin,'select support_is_admin() as admin')).rows[0].admin,false);
 assert.equal((await as(admin,'delete from support_threads where id=$1 returning id',[thread])).rows.length,0);
});

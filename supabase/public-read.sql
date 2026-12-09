begin;
grant select on public.support_threads, public.support_replies to anon;
drop policy if exists thread_public_read on public.support_threads;
drop policy if exists reply_public_read on public.support_replies;
create policy thread_public_read on public.support_threads for select to anon using(true);
create policy reply_public_read on public.support_replies for select to anon using(true);
commit;

begin;
grant select on public.support_threads, public.support_replies to anon;
create policy thread_public_read on public.support_threads for select to anon using(true);
create policy reply_public_read on public.support_replies for select to anon using(true);
commit;

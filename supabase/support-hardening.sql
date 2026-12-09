-- Existing and fresh installations: run after support.sql. Safe to re-run.
begin;
create or replace function public.support_before_post() returns trigger
language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
 if actor is null then raise exception 'Sign in required'; end if;
 if not exists(select 1 from auth.users where id=actor and email_confirmed_at is not null) then
  raise exception 'Confirm your email before posting';
 end if;
 -- Never trust client-supplied identity, timestamps or moderator badges.
 new.author=actor;
 new.created_at=now();
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text,0));
 if tg_table_name='support_threads' then
  if (select count(*) from public.support_threads where author=actor and created_at>now()-interval '1 hour')>=5 then
   raise exception 'Thread limit reached. Try again later.';
  end if;
  new.status='Open'; new.activity_at=now();
 else
  if (select count(*) from public.support_replies where author=actor and created_at>now()-interval '1 minute')>=5 then
   raise exception 'Reply limit reached. Try again later.';
  end if;
  new.is_admin=public.support_is_admin();
  update public.support_threads set activity_at=now(),
   status=case when new.is_admin then 'Answered' else 'Open' end
   where id=new.thread_id and status<>'Resolved';
  if not found then raise exception 'Thread is closed'; end if;
 end if;
 return new;
end $$;
revoke all on function public.support_before_post() from public,anon,authenticated;

create or replace function public.support_status_activity() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.status is distinct from old.status then new.activity_at=now(); end if;
 return new;
end $$;
revoke all on function public.support_status_activity() from public,anon,authenticated;
drop trigger if exists support_status_changed on public.support_threads;
create trigger support_status_changed before update of status on public.support_threads
 for each row execute function public.support_status_activity();

-- Reassert column grants so authors cannot submit author IDs or role badges.
revoke all on public.support_admins from public,anon,authenticated;
revoke all on function public.support_is_admin() from public,anon;
grant execute on function public.support_is_admin() to authenticated;
revoke all on public.support_threads,public.support_replies from anon,authenticated;
grant select on public.support_threads,public.support_replies to anon,authenticated;
grant insert(title,body,version,category) on public.support_threads to authenticated;
grant insert(thread_id,body) on public.support_replies to authenticated;
grant update(status),delete on public.support_threads to authenticated;
grant delete on public.support_replies to authenticated;
drop policy if exists thread_public_read on public.support_threads;
drop policy if exists reply_public_read on public.support_replies;
create policy thread_public_read on public.support_threads for select to anon using(true);
create policy reply_public_read on public.support_replies for select to anon using(true);
alter table public.support_admins enable row level security;
alter table public.support_threads enable row level security;
alter table public.support_replies enable row level security;
create index if not exists support_threads_activity on public.support_threads(activity_at desc,id desc);
create index if not exists support_threads_created on public.support_threads(created_at desc,id desc);
commit;

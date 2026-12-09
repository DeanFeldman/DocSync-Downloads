-- Run once in a dedicated Supabase project.
create table public.support_admins(user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.support_admins enable row level security;
revoke all on public.support_admins from anon, authenticated;
create function public.support_is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.support_admins where user_id=auth.uid());
$$;
revoke all on function public.support_is_admin() from public;
grant execute on function public.support_is_admin() to authenticated;
create table public.support_threads(
 id uuid primary key default gen_random_uuid(), author uuid not null references auth.users(id) on delete cascade default auth.uid(),
 title text not null check(char_length(trim(title)) between 1 and 160),
 body text not null check(char_length(trim(body)) between 1 and 10000),
 version text not null default '' check(char_length(version)<=80),
 category text not null default 'Other' check(category in ('Installation','Editing','Sync','Other')),
 status text not null default 'Open' check(status in ('Open','Answered','Resolved')),
 created_at timestamptz not null default now(), activity_at timestamptz not null default now()
);
create table public.support_replies(
 id uuid primary key default gen_random_uuid(), thread_id uuid not null references public.support_threads(id) on delete cascade,
 author uuid not null references auth.users(id) on delete cascade default auth.uid(),
 body text not null check(char_length(trim(body)) between 1 and 10000),
 is_admin boolean not null default false, created_at timestamptz not null default now()
);
alter table public.support_threads enable row level security;
alter table public.support_replies enable row level security;
revoke all on public.support_threads,public.support_replies from anon,authenticated;
grant select on public.support_threads,public.support_replies to authenticated;
grant insert(title,body,version,category) on public.support_threads to authenticated;
grant insert(thread_id,body) on public.support_replies to authenticated;
grant update(status),delete on public.support_threads to authenticated;
grant delete on public.support_replies to authenticated;
create policy thread_read on public.support_threads for select to authenticated using(true);
create policy reply_read on public.support_replies for select to authenticated using(true);
create policy thread_create on public.support_threads for insert to authenticated with check(author=auth.uid() and status='Open');
create policy reply_create on public.support_replies for insert to authenticated with check(author=auth.uid() and exists(select 1 from public.support_threads t where t.id=thread_id and t.status<>'Resolved'));
create policy thread_status on public.support_threads for update to authenticated using(public.support_is_admin()) with check(public.support_is_admin());
create policy thread_delete on public.support_threads for delete to authenticated using(public.support_is_admin());
create policy reply_delete on public.support_replies for delete to authenticated using(public.support_is_admin());
create index support_threads_author_time on public.support_threads(author,created_at);
create index support_replies_author_time on public.support_replies(author,created_at);
create index support_replies_thread on public.support_replies(thread_id,created_at);
create function public.support_before_post() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text,0));
 if tg_table_name='support_threads' then
  if (select count(*) from public.support_threads where author=auth.uid() and created_at>now()-interval '1 hour')>=5 then raise exception 'Thread limit reached. Try again later.'; end if;
 else
  if (select count(*) from public.support_replies where author=auth.uid() and created_at>now()-interval '1 minute')>=5 then raise exception 'Reply limit reached. Try again later.'; end if;
  new.is_admin=public.support_is_admin();
  update public.support_threads set activity_at=now() where id=new.thread_id and status<>'Resolved';
  if not found then raise exception 'Thread is closed'; end if;
 end if;
 return new;
end $$;
revoke all on function public.support_before_post() from public;
create trigger support_thread_guard before insert on public.support_threads for each row execute function public.support_before_post();
create trigger support_reply_guard before insert on public.support_replies for each row execute function public.support_before_post();
-- Account deletion is handled by an administrator in Auth; cascading deletes remove authored threads and replies.

-- Public discussion browsing; no anonymous writes.
grant select on public.support_threads, public.support_replies to anon;
create policy thread_public_read on public.support_threads for select to anon using(true);
create policy reply_public_read on public.support_replies for select to anon using(true);

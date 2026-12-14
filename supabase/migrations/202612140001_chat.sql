-- Apply once to an empty, dedicated chat project. Abort on any name collision.
begin;
create table public.chat_access (
 uid text primary key, expires_at timestamptz not null default '-infinity',
 blocked_until timestamptz not null default '-infinity'
);
create table public.conversations (
 id text primary key default gen_random_uuid()::text,
 user_a text not null, user_b text not null, unique(user_a,user_b),
 check(user_a collate "C" < user_b collate "C"),
 last_message jsonb, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on public.conversations(user_a,updated_at desc);
create index on public.conversations(user_b,updated_at desc);
create table public.conversation_members (
 conversation_id text references public.conversations on delete cascade,
 user_id text, unread integer not null default 0 check(unread>=0), last_read_at timestamptz,
 primary key(conversation_id,user_id)
);
create index on public.conversation_members(user_id);
create function public.check_member() returns trigger language plpgsql set search_path='' as $$
begin
 if not exists(select 1 from public.conversations where id=new.conversation_id and new.user_id in(user_a,user_b))
 then raise exception 'invalid participant'; end if;
 return new;
end $$;
create trigger valid_member before insert or update of user_id,conversation_id on public.conversation_members
 for each row execute function public.check_member();
create table public.messages (
 conversation_id text, id text default gen_random_uuid()::text, sender_id text not null,
 body text not null default '', image_path text unique, image_mime text, legacy_drive_file_id text,
 created_at timestamptz not null default clock_timestamp(), primary key(conversation_id,id),
 foreign key(conversation_id,sender_id) references public.conversation_members on delete cascade
);
create index on public.messages(conversation_id,created_at desc,id desc);
create index on public.messages(sender_id) where image_path is not null;
create table public.chat_typing (
 conversation_id text,user_id text,until_at timestamptz not null,
 primary key(conversation_id,user_id),foreign key(conversation_id,user_id) references public.conversation_members on delete cascade
);
alter table public.chat_access enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.chat_typing enable row level security;
revoke all on public.chat_access,public.conversations,public.conversation_members,public.messages,public.chat_typing from public,anon,authenticated;
grant select on public.conversations,public.conversation_members,public.messages,public.chat_typing to authenticated;
grant select,insert,update,delete on public.chat_access,public.conversations,public.conversation_members,public.messages,public.chat_typing to service_role;

create function public.chat_uid() returns text language sql stable security definer set search_path='' as $$
 select uid from public.chat_access where uid=auth.jwt()->>'sub'
 and auth.jwt()->>'aud'='kerala-explorers-hub'
 and auth.jwt()->>'iss'='https://securetoken.google.com/kerala-explorers-hub'
 and auth.jwt()->>'role'='authenticated'
 and (auth.jwt()->>'exp')::bigint>extract(epoch from now())
 and blocked_until<=now() and expires_at>now()
$$;
create policy participants on public.conversations for select to authenticated using ((select public.chat_uid()) in(user_a,user_b));
create policy participants on public.conversation_members for select to authenticated using (conversation_id in(select id from public.conversations));
create policy participants on public.messages for select to authenticated using (conversation_id in(select id from public.conversations));
create policy participants on public.chat_typing for select to authenticated using (conversation_id in(select id from public.conversations));

create function public.chat_type(p_conv text) returns void language plpgsql security definer set search_path='' as $$
declare u text:=public.chat_uid();
begin
 if u is null or not exists(select 1 from public.conversations where id=p_conv and u in(user_a,user_b)) then raise exception 'denied'; end if;
 insert into public.chat_typing values(p_conv,u,now()+interval '5 seconds')
 on conflict(conversation_id,user_id) do update set until_at=excluded.until_at
 where public.chat_typing.until_at<now()+interval '3 seconds';
end $$;

-- Only the trusted Worker may renew a short read lease. A renewal never clears a block.
create function public.chat_lease(p_uid text,p_exp timestamptz) returns boolean language plpgsql set search_path='' as $$
begin
 insert into public.chat_access(uid,expires_at) values(p_uid,least(p_exp,now()+interval '16 minutes'))
 on conflict(uid) do update set expires_at=excluded.expires_at where public.chat_access.blocked_until<=now();
 return found;
end $$;
create function public.chat_open(p_user_a text,p_user_b text) returns text language plpgsql set search_path='' as $$
declare cid text;
begin
 if exists(select 1 from public.chat_access where uid in(p_user_a,p_user_b) and blocked_until>now()) then raise exception 'blocked'; end if;
 insert into public.conversations(user_a,user_b) values(p_user_a,p_user_b) on conflict(user_a,user_b) do nothing;
 select id into strict cid from public.conversations where user_a=p_user_a and user_b=p_user_b for update;
 insert into public.conversation_members(conversation_id,user_id) values(cid,p_user_a),(cid,p_user_b) on conflict do nothing;
 return cid;
end $$;
create function public.chat_deliver(p_user_a text,p_user_b text,p_sender text,p_body text,p_image_path text,p_image_mime text)
returns text language plpgsql set search_path='' as $$
declare cid text; ts timestamptz;
begin
 if p_sender not in(p_user_a,p_user_b) or length(p_body)>2000 or (trim(p_body)='' and p_image_path is null) then raise exception 'invalid message'; end if;
 cid:=public.chat_open(p_user_a,p_user_b);
 ts:=clock_timestamp();
 insert into public.messages(conversation_id,sender_id,body,image_path,image_mime,created_at)
 values(cid,p_sender,p_body,p_image_path,p_image_mime,ts);
 update public.conversations set updated_at=ts,last_message=jsonb_build_object('text',left(p_body,160),'sender_id',p_sender,'has_image',p_image_path is not null,'at',ts) where id=cid;
 update public.conversation_members set unread=unread+1 where conversation_id=cid and user_id<>p_sender;
 return cid;
end $$;
create function public.chat_mark_read(p_conv text,p_user text,p_last text) returns boolean language plpgsql set search_path='' as $$
begin
 perform 1 from public.conversations where id=p_conv and p_user in(user_a,user_b) for update;
 if not found then return false; end if;
 if (select id from public.messages where conversation_id=p_conv order by created_at desc,id desc limit 1) is distinct from p_last then return false; end if;
 update public.conversation_members set unread=0,last_read_at=clock_timestamp() where conversation_id=p_conv and user_id=p_user and unread>0;
 return true;
end $$;
revoke execute on function public.chat_uid(),public.chat_type(text),public.check_member(),public.chat_open(text,text),public.chat_lease(text,timestamptz),public.chat_deliver(text,text,text,text,text,text),public.chat_mark_read(text,text,text) from public,anon,authenticated;
grant execute on function public.chat_uid(),public.chat_type(text) to authenticated;
grant execute on function public.chat_open(text,text),public.chat_lease(text,timestamptz),public.chat_deliver(text,text,text,text,text,text),public.chat_mark_read(text,text,text) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('chat-images','chat-images',false,3145728,array['image/webp','image/jpeg','image/png']);
create policy private_chat on storage.objects as restrictive for all to anon,authenticated
 using(bucket_id<>'chat-images') with check(bucket_id<>'chat-images');
-- Never broadcast deleted primary keys. Require a dedicated empty publication.
do $$ begin
 if exists(select from pg_publication_tables where pubname='supabase_realtime') then raise exception 'use a dedicated chat project'; end if;
end $$;
alter publication supabase_realtime set (publish='insert, update');
alter publication supabase_realtime add table public.messages,public.conversations,public.conversation_members,public.chat_typing;
commit;

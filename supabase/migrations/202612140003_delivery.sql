-- Incremental. Quiesce chat writes before installing and switching the Worker.
begin;
alter table public.messages add column submission_id uuid;
create unique index messages_once on public.messages(sender_id,submission_id) where submission_id is not null;
-- Storage is modified only through its HTTP API. This fence prevents new references
-- during, or after, an uncertain delete. No browser grants.
create table public.chat_retired_objects(path text primary key, retry_at timestamptz not null default now());
alter table public.chat_retired_objects enable row level security;
revoke all on public.chat_retired_objects from public,anon,authenticated;
create function public.chat_image_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.image_path is null then return new; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.image_path,77));
 if exists(select from public.chat_retired_objects where path=new.image_path)
 or not exists(select from storage.objects where bucket_id='chat-images' and name=new.image_path)
 then raise exception 'image unavailable'; end if;
 return new;
end $$;
create trigger image_guard before insert or update of image_path on public.messages
 for each row execute function public.chat_image_guard();

create function public.chat_collect() returns text language plpgsql security definer set search_path='' as $$
declare candidate text;
begin
 -- Revisit unfinished deletes, including an upload arriving late at a fenced path.
 select o.name into candidate from storage.objects o
 left join public.chat_retired_objects r on r.path=o.name
 where o.bucket_id='chat-images' and o.created_at<now()-interval '48 hours'
 and o.name ~ '^[A-Za-z0-9_-]{1,128}/[a-f0-9-]{36}(-[a-f0-9]{64})?[.](jpg|jpeg|webp|png)$'
 and (r.retry_at is null or r.retry_at<=now())
 and not exists(select from public.messages where image_path=o.name)
 order by o.created_at,o.name limit 1;
 if candidate is null then return null; end if;
 perform pg_advisory_xact_lock(hashtextextended(candidate,77));
 if exists(select from public.messages where image_path=candidate) then return null; end if;
 insert into public.chat_retired_objects values(candidate,now()+interval '1 hour')
 on conflict(path) do update set retry_at=excluded.retry_at where public.chat_retired_objects.retry_at<=now();
 if found then return candidate; end if;
 return null;
end $$;

-- Detach first. On failure the object is now an orphan eligible for the sweep.
create function public.chat_detach(p_uid text) returns text language plpgsql security definer set search_path='' as $$
declare candidate text;
begin
 if not exists(select from public.chat_access where uid=p_uid and blocked_until='infinity') then raise exception 'not locked'; end if;
 select image_path into candidate from public.messages where sender_id=p_uid and image_path is not null limit 1 for update;
 if candidate is null then return null; end if;
 if split_part(candidate,'/',1)<>p_uid or candidate !~ '^[A-Za-z0-9_-]+/[a-zA-Z0-9_-]+[.](png|jpg|jpeg|webp)$' then raise exception 'check ownership'; end if;
 perform pg_advisory_xact_lock(hashtextextended(candidate,77));
 insert into public.chat_retired_objects(path) values(candidate);
 update public.messages set image_path=null where sender_id=p_uid and image_path=candidate;
 return candidate;
end $$;
create function public.chat_send(p_user_a text,p_user_b text,p_sender text,p_body text,p_image_path text,p_image_mime text,p_submission uuid)
returns text language plpgsql set search_path='' as $$
declare cid text; ts timestamptz; prior public.messages;
begin
 if p_submission is null or p_sender not in(p_user_a,p_user_b) or length(p_body)>2000 or (trim(p_body)='' and p_image_path is null)
 or (p_image_path is not null and (split_part(p_image_path,'/',1)<>p_sender or split_part(p_image_path,'/',2) not like p_submission::text||'-%'))
 then raise exception 'invalid message'; end if;
 perform 1 from public.chat_access where uid in(p_user_a,p_user_b) order by uid for share;
 cid:=public.chat_open(p_user_a,p_user_b);
 select * into prior from public.messages where sender_id=p_sender and submission_id=p_submission;
 if found then
  if prior.conversation_id<>cid or prior.body<>p_body or prior.image_path is distinct from p_image_path or prior.image_mime is distinct from p_image_mime
  then raise exception 'submission reused'; end if;
  return cid;
 end if;
 -- chat_open holds the conversation lock. Keep the cursor strictly increasing.
 select greatest(clock_timestamp(),max(created_at)+interval '1 microsecond') into ts from public.messages where conversation_id=cid;
 insert into public.messages(conversation_id,sender_id,body,image_path,image_mime,created_at,submission_id)
 values(cid,p_sender,p_body,p_image_path,p_image_mime,ts,p_submission);
 update public.conversations set updated_at=ts,last_message=jsonb_build_object('text',left(p_body,160),'sender_id',p_sender,'has_image',p_image_path is not null,'at',ts) where id=cid;
 update public.conversation_members set unread=unread+1 where conversation_id=cid and user_id<>p_sender;
 return cid;
end $$;
revoke execute on function public.chat_deliver(text,text,text,text,text,text) from service_role;
revoke all on function public.chat_send(text,text,text,text,text,text,uuid), public.chat_image_guard(),public.chat_collect(),public.chat_detach(text) from public,anon,authenticated;
grant execute on function public.chat_send(text,text,text,text,text,text,uuid),public.chat_collect(),public.chat_detach(text) to service_role;
create function public.chat_prune(p_uid text) returns boolean language plpgsql set search_path='' as $$
declare cid text;
begin
 if not exists(select from public.chat_access where uid=p_uid and blocked_until='infinity') then raise exception 'not locked'; end if;
 select id into cid from public.conversations where p_uid in(user_a,user_b)
 and exists(select from public.conversation_members where conversation_id=id and user_id=p_uid)
 order by id limit 1 for update;
 if cid is null then return false; end if;
 if exists(select from public.messages where sender_id=p_uid and image_path is not null) then raise exception 'detach first'; end if;
 delete from public.messages where conversation_id=cid and id in(select id from public.messages where conversation_id=cid and sender_id=p_uid limit 100);
 if exists(select from public.messages where conversation_id=cid and sender_id=p_uid) then return true; end if;
 delete from public.conversation_members where conversation_id=cid and user_id=p_uid;
 update public.conversation_members set unread=0 where conversation_id=cid;
 update public.conversations set last_message=null where id=cid;
 delete from public.conversations where id=cid and not exists(select from public.messages where conversation_id=cid);
 return exists(select from public.conversation_members where user_id=p_uid);
end $$;
revoke all on function public.chat_prune(text) from public,anon,authenticated;
grant execute on function public.chat_prune(text) to service_role;
commit;

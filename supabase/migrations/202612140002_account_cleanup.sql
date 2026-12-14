-- Called only after a confirmed deletion, following removal of the sender's private objects.
begin;
create function public.chat_forget(p_uid text) returns void language plpgsql set search_path='' as $$
begin
 if not exists(select from public.chat_access where uid=p_uid and blocked_until='infinity') then raise exception 'account not locked'; end if;
 perform 1 from public.conversations where p_uid in(user_a,user_b) order by id for update;
 delete from public.messages where sender_id=p_uid;
 delete from public.chat_typing where user_id=p_uid;
 update public.conversation_members set unread=0,last_read_at=null where user_id=p_uid;
 update public.conversation_members m set unread=0 where conversation_id in
 (select id from public.conversations where p_uid in(user_a,user_b)) and m.user_id<>p_uid;
 update public.conversations set last_message=null where p_uid in(user_a,user_b);
 -- Remove empty threads. Recipients keep their own messages, including their own attachments.
 delete from public.conversations c where p_uid in(user_a,user_b)
 and not exists(select 1 from public.messages where conversation_id=c.id);
end $$;
revoke all on function public.chat_forget(text) from public,anon,authenticated;
grant execute on function public.chat_forget(text) to service_role;
commit;

-- Feedback inbox for administrators, with the sender's name and email.
-- Signed-in senders are known from their Google account, so they need not type
-- their contact details; administrators see who wrote and can reply.
-- Anonymous senders show only the optional contact they typed.
create function public.ft_feedback_inbox() returns table(
 id uuid, created timestamptz, message text, contact text, page text,
 sender_id uuid, sender_name text, sender_email text)
language plpgsql stable security definer set search_path='' as $$
begin
 if not ft_private.is_admin() then raise exception 'Only administrators can read feedback.' using errcode='insufficient_privilege'; end if;
 return query
  select f.id,f.created,f.message,f.contact,f.page,f.created_by,
   nullif(coalesce(u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name',''),''),u.email::text
  from public.ft_feedback f left join auth.users u on u.id=f.created_by
  order by f.created desc limit 500;
end $$;
revoke all on function public.ft_feedback_inbox() from public,anon;
grant execute on function public.ft_feedback_inbox() to authenticated;

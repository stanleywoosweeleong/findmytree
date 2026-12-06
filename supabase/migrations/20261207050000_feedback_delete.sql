-- Administrators can delete feedback (test messages, spam) from the Feedback screen.
grant delete on public.ft_feedback to authenticated;
create policy "Administrators delete feedback" on public.ft_feedback for delete to authenticated
using ((select ft_private.is_admin()));

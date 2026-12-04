create policy "Deny client bootstrap access" on ft_private.admin_bootstrap for all to anon,authenticated using(false) with check(false);

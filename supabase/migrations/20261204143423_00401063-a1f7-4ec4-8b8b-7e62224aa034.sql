
revoke execute on function public.admin_list_users() from public, anon;
revoke execute on function public.admin_set_user_active(uuid, boolean) from public, anon;
revoke execute on function public.admin_metrics() from public, anon;
grant execute on function public.admin_list_users() to authenticated, service_role;
grant execute on function public.admin_set_user_active(uuid, boolean) to authenticated, service_role;
grant execute on function public.admin_metrics() to authenticated, service_role;

-- School ERP — restrict trigger-only functions to the trigger machinery.
-- These functions are never called through the Data API. Revoking EXECUTE from
-- API roles removes an unnecessary attack surface without affecting triggers.

revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.validate_school_settings() from public, anon, authenticated;
revoke all on function public.validate_profile_link() from public, anon, authenticated;
revoke all on function public.prevent_linked_staff_role_change() from public, anon, authenticated;
revoke all on function public.validate_teacher_assignment() from public, anon, authenticated;
revoke all on function public.set_exam_published_at() from public, anon, authenticated;
revoke all on function public.prevent_exam_subject_delete_with_marks() from public, anon, authenticated;
revoke all on function public.prevent_exam_subject_lower_max() from public, anon, authenticated;
revoke all on function public.prevent_published_exam_subject_changes() from public, anon, authenticated;
revoke all on function public.validate_attendance() from public, anon, authenticated;
revoke all on function public.validate_marks() from public, anon, authenticated;

-- Supabase creates this helper on some projects. It is not part of the ERP
-- schema, but it does not need to be callable by API roles.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke all on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end;
$$;

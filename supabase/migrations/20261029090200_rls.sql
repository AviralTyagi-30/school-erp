-- School ERP — Row Level Security and least-privilege grants.
-- Deny by default. Every policy below is additive; there is no table-wide
-- public access and no client write access to attendance, marks or audit data.

alter table public.school_settings enable row level security;
alter table public.classes enable row level security;
alter table public.subjects enable row level security;
alter table public.students enable row level security;
alter table public.staff enable row level security;
alter table public.profiles enable row level security;
alter table public.teacher_assignments enable row level security;
alter table public.exams enable row level security;
alter table public.exam_subjects enable row level security;
alter table public.attendance enable row level security;
alter table public.marks enable row level security;
alter table public.attendance_audit enable row level security;
alter table public.marks_audit enable row level security;

-- ---------------------------------------------------------------------------
-- School settings
-- ---------------------------------------------------------------------------
create policy school_settings_read on public.school_settings
for select to authenticated using (true);

create policy school_settings_admin_update on public.school_settings
for update to authenticated
using (public.is_admin())
with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Classes and subjects
-- ---------------------------------------------------------------------------
create policy classes_read on public.classes
for select to authenticated
using (
  public.is_admin()
  or public.is_teacher_assigned(id, null)
  or public.current_student_class_id() = id
);

create policy classes_admin_insert on public.classes
for insert to authenticated with check (public.is_admin());

create policy classes_admin_update on public.classes
for update to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy subjects_read on public.subjects
for select to authenticated
using (
  public.is_admin()
  or exists (
    select 1
    from public.teacher_assignments ta
    where ta.subject_id = subjects.id
      and ta.teacher_id = public.current_staff_id()
      and ta.is_active
  )
);

create policy subjects_admin_insert on public.subjects
for insert to authenticated with check (public.is_admin());

create policy subjects_admin_update on public.subjects
for update to authenticated
using (public.is_admin())
with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Student and staff records
-- ---------------------------------------------------------------------------
create policy students_read on public.students
for select to authenticated
using (
  public.is_admin()
  or id = public.current_student_id()
  or public.is_teacher_assigned(class_id, null)
);

create policy students_admin_insert on public.students
for insert to authenticated with check (public.is_admin());

create policy students_admin_update on public.students
for update to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy staff_read on public.staff
for select to authenticated
using (
  public.is_admin()
  or id = public.current_staff_id()
);

create policy staff_admin_insert on public.staff
for insert to authenticated with check (public.is_admin());

create policy staff_admin_update on public.staff
for update to authenticated
using (public.is_admin())
with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Auth profiles: read only from the browser. Accounts are created and changed
-- only by the trusted Edge Functions using a server-side service role.
-- ---------------------------------------------------------------------------
create policy profiles_read_own_or_admin on public.profiles
for select to authenticated
using (
  (id = auth.uid() and public.auth_role() is not null)
  or public.is_admin()
);

-- ---------------------------------------------------------------------------
-- Teaching assignments
-- ---------------------------------------------------------------------------
create policy teacher_assignments_read on public.teacher_assignments
for select to authenticated
using (
  public.is_admin()
  or teacher_id = public.current_staff_id()
);

create policy teacher_assignments_admin_insert on public.teacher_assignments
for insert to authenticated with check (public.is_admin());

create policy teacher_assignments_admin_update on public.teacher_assignments
for update to authenticated
using (public.is_admin())
with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Exams
-- ---------------------------------------------------------------------------
create policy exams_read on public.exams
for select to authenticated
using (
  public.is_admin()
  or public.is_teacher_assigned(class_id, null)
  or (is_published and class_id = public.current_student_class_id())
);

create policy exams_admin_insert on public.exams
for insert to authenticated with check (public.is_admin());

create policy exams_admin_update on public.exams
for update to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy exam_subjects_read on public.exam_subjects
for select to authenticated
using (
  public.is_admin()
  or public.teacher_can_access_exam_subject(exam_id, subject_id)
  or public.student_can_see_exam(exam_id)
);

create policy exam_subjects_admin_insert on public.exam_subjects
for insert to authenticated with check (public.is_admin());

create policy exam_subjects_admin_update on public.exam_subjects
for update to authenticated
using (public.is_admin())
with check (public.is_admin());

create policy exam_subjects_admin_delete on public.exam_subjects
for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Attendance and marks are read-only to clients. All writes go through the
-- audited save_attendance() / save_marks() functions.
-- ---------------------------------------------------------------------------
create policy attendance_read on public.attendance
for select to authenticated
using (
  public.is_admin()
  or public.is_teacher_assigned(class_id, null)
  or student_id = public.current_student_id()
);

create policy marks_read on public.marks
for select to authenticated
using (
  public.is_admin()
  or public.teacher_can_access_exam_subject(exam_id, subject_id)
  or (student_id = public.current_student_id() and public.student_can_see_exam(exam_id))
);

-- ---------------------------------------------------------------------------
-- Audit trail
-- ---------------------------------------------------------------------------
create policy attendance_audit_read on public.attendance_audit
for select to authenticated
using (
  public.is_admin()
  or public.is_teacher_assigned(class_id, null)
);

create policy marks_audit_read on public.marks_audit
for select to authenticated
using (
  public.is_admin()
  or public.teacher_can_access_exam_subject(exam_id, subject_id)
);

-- ---------------------------------------------------------------------------
-- Least-privilege grants
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;

grant usage on schema public to authenticated;

grant select on
  public.school_settings,
  public.classes,
  public.subjects,
  public.students,
  public.staff,
  public.profiles,
  public.teacher_assignments,
  public.exams,
  public.exam_subjects,
  public.attendance,
  public.marks,
  public.attendance_audit,
  public.marks_audit
to authenticated;

grant insert, update on
  public.classes,
  public.subjects,
  public.students,
  public.staff,
  public.teacher_assignments,
  public.exams,
  public.exam_subjects
to authenticated;

grant update on public.school_settings to authenticated;
grant delete on public.exam_subjects to authenticated;

-- Helper functions are needed while evaluating RLS policies. RPC functions are
-- granted explicitly in the next migration.
revoke all on function public.auth_role() from public, anon;
revoke all on function public.is_admin() from public, anon;
revoke all on function public.current_student_id() from public, anon;
revoke all on function public.current_student_class_id() from public, anon;
revoke all on function public.current_staff_id() from public, anon;
revoke all on function public.is_teacher_assigned(uuid, uuid) from public, anon;
revoke all on function public.teacher_can_access_exam_subject(uuid, uuid) from public, anon;
revoke all on function public.student_can_see_exam(uuid) from public, anon;
revoke all on function public.school_today() from public, anon;

grant execute on function public.auth_role() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.current_student_id() to authenticated;
grant execute on function public.current_student_class_id() to authenticated;
grant execute on function public.current_staff_id() to authenticated;
grant execute on function public.is_teacher_assigned(uuid, uuid) to authenticated;
grant execute on function public.teacher_can_access_exam_subject(uuid, uuid) to authenticated;
grant execute on function public.student_can_see_exam(uuid) to authenticated;
grant execute on function public.school_today() to authenticated;

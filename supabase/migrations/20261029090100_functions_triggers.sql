-- School ERP — helper functions, validation triggers and role helpers.

-- ---------------------------------------------------------------------------
-- Small helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.school_today()
returns date
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select (
    now() at time zone coalesce(
      nullif(btrim((select school_timezone from public.school_settings where id = true)), ''),
      'UTC'
    )
  )::date;
$$;

create or replace function public.auth_role()
returns public.user_role
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.role
  from public.profiles p
  left join public.students s on s.id = p.student_id
  left join public.staff st on st.id = p.staff_id
  where p.id = auth.uid()
    and p.is_active
    and (
      case p.role
        when 'student' then coalesce(s.is_active, false)
        else coalesce(st.is_active, false)
      end
    );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(public.auth_role() in ('principal', 'admin'), false);
$$;

create or replace function public.current_student_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select s.id
  from public.profiles p
  join public.students s on s.id = p.student_id
  where p.id = auth.uid()
    and p.is_active
    and p.role = 'student'
    and s.is_active;
$$;

create or replace function public.current_student_class_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select s.class_id
  from public.students s
  where s.id = public.current_student_id();
$$;

create or replace function public.current_staff_id()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select st.id
  from public.profiles p
  join public.staff st on st.id = p.staff_id
  where p.id = auth.uid()
    and p.is_active
    and p.role in ('teacher', 'principal', 'admin')
    and st.is_active;
$$;

create or replace function public.is_teacher_assigned(p_class_id uuid, p_subject_id uuid default null)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.teacher_assignments ta
    where ta.teacher_id = public.current_staff_id()
      and ta.class_id = p_class_id
      and ta.is_active
      and (p_subject_id is null or ta.subject_id = p_subject_id)
  );
$$;

create or replace function public.teacher_can_access_exam_subject(p_exam_id uuid, p_subject_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.exams e
    where e.id = p_exam_id
      and public.is_teacher_assigned(e.class_id, p_subject_id)
  );
$$;

create or replace function public.student_can_see_exam(p_exam_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.exams e
    where e.id = p_exam_id
      and e.is_published
      and e.class_id = public.current_student_class_id()
  );
$$;

-- ---------------------------------------------------------------------------
-- Timestamp triggers
-- ---------------------------------------------------------------------------
create trigger classes_set_updated_at before update on public.classes
for each row execute function public.set_updated_at();

create trigger subjects_set_updated_at before update on public.subjects
for each row execute function public.set_updated_at();

create trigger students_set_updated_at before update on public.students
for each row execute function public.set_updated_at();

create trigger staff_set_updated_at before update on public.staff
for each row execute function public.set_updated_at();

create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();

create trigger teacher_assignments_set_updated_at before update on public.teacher_assignments
for each row execute function public.set_updated_at();

create trigger exams_set_updated_at before update on public.exams
for each row execute function public.set_updated_at();

create trigger exam_subjects_set_updated_at before update on public.exam_subjects
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- School settings validation
-- ---------------------------------------------------------------------------
create or replace function public.validate_school_settings()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.school_timezone = btrim(new.school_timezone);
  if new.school_timezone = '' then
    raise exception 'School timezone is required.';
  end if;
  begin
    perform (now() at time zone new.school_timezone);
  exception when others then
    raise exception 'The school timezone "%" is not a valid timezone name.', new.school_timezone;
  end;
  return new;
end;
$$;

create trigger school_settings_validate before insert or update on public.school_settings
for each row execute function public.validate_school_settings();

-- ---------------------------------------------------------------------------
-- Account / profile integrity
-- ---------------------------------------------------------------------------
create or replace function public.validate_profile_link()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_student_active boolean;
  v_staff_role public.user_role;
  v_staff_active boolean;
begin
  if new.role = 'student' then
    select s.is_active into v_student_active
    from public.students s
    where s.id = new.student_id;

    if not found then
      raise exception 'The linked student record does not exist.';
    end if;
    if not v_student_active then
      raise exception 'An account cannot be linked to an inactive student record.';
    end if;
  else
    select st.role, st.is_active into v_staff_role, v_staff_active
    from public.staff st
    where st.id = new.staff_id;

    if not found then
      raise exception 'The linked staff record does not exist.';
    end if;
    if v_staff_role <> new.role then
      raise exception 'The account role must match the linked staff role.';
    end if;
    if not v_staff_active then
      raise exception 'An account cannot be linked to an inactive staff record.';
    end if;
  end if;

  return new;
end;
$$;

create trigger profiles_validate_link before insert or update on public.profiles
for each row execute function public.validate_profile_link();

create or replace function public.prevent_linked_staff_role_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.role <> old.role and exists (
    select 1 from public.profiles p where p.staff_id = new.id
  ) then
    raise exception 'A staff member''s role cannot be changed while a login account is linked. Deactivate the account first.';
  end if;
  return new;
end;
$$;

create trigger staff_protect_linked_role before update on public.staff
for each row execute function public.prevent_linked_staff_role_change();

-- ---------------------------------------------------------------------------
-- Assignment integrity
-- ---------------------------------------------------------------------------
create or replace function public.validate_teacher_assignment()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role public.user_role;
begin
  select st.role into v_role from public.staff st where st.id = new.teacher_id;
  if v_role is distinct from 'teacher' then
    raise exception 'Only staff members with the Teacher role can be assigned to a class and subject.';
  end if;
  return new;
end;
$$;

create trigger teacher_assignments_validate
before insert or update on public.teacher_assignments
for each row execute function public.validate_teacher_assignment();

-- ---------------------------------------------------------------------------
-- Exam configuration integrity
-- ---------------------------------------------------------------------------
create or replace function public.set_exam_published_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.is_published then
    if tg_op = 'INSERT' or old.is_published is distinct from true then
      if not exists (
        select 1 from public.exam_subjects es where es.exam_id = new.id
      ) then
        raise exception 'Add at least one subject and maximum mark before publishing results.';
      end if;
      new.published_at = now();
    end if;
  else
    new.published_at = null;
  end if;
  return new;
end;
$$;

create trigger exams_set_published_at before insert or update on public.exams
for each row execute function public.set_exam_published_at();

create or replace function public.prevent_exam_subject_delete_with_marks()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if exists (
    select 1 from public.marks m
    where m.exam_id = old.exam_id and m.subject_id = old.subject_id
  ) then
    raise exception 'This subject already has marks for the exam and cannot be removed.';
  end if;
  return old;
end;
$$;

create trigger exam_subjects_protect_delete
before delete on public.exam_subjects
for each row execute function public.prevent_exam_subject_delete_with_marks();

create or replace function public.prevent_exam_subject_lower_max()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.max_marks < old.max_marks and exists (
    select 1 from public.marks m
    where m.exam_id = new.exam_id
      and m.subject_id = new.subject_id
      and m.marks > new.max_marks
  ) then
    raise exception 'Maximum marks cannot be lower than a mark already entered for this subject.';
  end if;
  return new;
end;
$$;

create trigger exam_subjects_protect_max
before update of max_marks on public.exam_subjects
for each row execute function public.prevent_exam_subject_lower_max();

create or replace function public.prevent_published_exam_subject_changes()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_exam_id uuid;
begin
  v_exam_id := case when tg_op = 'DELETE' then old.exam_id else new.exam_id end;

  if exists (
    select 1 from public.exams e where e.id = v_exam_id and e.is_published
  ) then
    raise exception 'Unpublish results before changing exam subjects or maximum marks.';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger exam_subjects_protect_published
before insert or update or delete on public.exam_subjects
for each row execute function public.prevent_published_exam_subject_changes();

-- ---------------------------------------------------------------------------
-- Attendance integrity
-- ---------------------------------------------------------------------------
create or replace function public.validate_attendance()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_student_class uuid;
  v_student_active boolean;
begin
  select s.class_id, s.is_active into v_student_class, v_student_active
  from public.students s
  where s.id = new.student_id;

  if not found then
    raise exception 'The student record does not exist.';
  end if;
  if v_student_class <> new.class_id then
    raise exception 'Attendance class does not match the student''s current class.';
  end if;
  if not v_student_active then
    raise exception 'Attendance cannot be recorded for an inactive student.';
  end if;
  if new.attendance_date > public.school_today() then
    raise exception 'Attendance cannot be recorded for a future date.';
  end if;
  return new;
end;
$$;

create trigger attendance_validate before insert or update on public.attendance
for each row execute function public.validate_attendance();

-- ---------------------------------------------------------------------------
-- Marks integrity
-- ---------------------------------------------------------------------------
create or replace function public.validate_marks()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_max numeric(7, 2);
  v_exam_class uuid;
  v_student_class uuid;
begin
  select es.max_marks, e.class_id
    into v_max, v_exam_class
  from public.exam_subjects es
  join public.exams e on e.id = es.exam_id
  where es.exam_id = new.exam_id and es.subject_id = new.subject_id;

  if not found then
    raise exception 'This subject is not configured for the selected exam.';
  end if;

  select s.class_id into v_student_class
  from public.students s
  where s.id = new.student_id;

  if not found then
    raise exception 'The student record does not exist.';
  end if;
  if v_student_class <> v_exam_class then
    raise exception 'The student is not in the class for which this exam was configured.';
  end if;
  if new.marks > v_max then
    raise exception 'Marks cannot be higher than the configured maximum of %.', v_max;
  end if;

  return new;
end;
$$;

create trigger marks_validate before insert or update on public.marks
for each row execute function public.validate_marks();

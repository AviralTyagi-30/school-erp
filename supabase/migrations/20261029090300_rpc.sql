-- School ERP — audited write operations and the student report-card query.
-- Browser clients cannot write attendance or marks directly. These functions
-- re-check the caller's role and scope on the database side.

-- ---------------------------------------------------------------------------
-- Attendance
-- ---------------------------------------------------------------------------
create or replace function public.save_attendance(
  p_class_id uuid,
  p_attendance_date date,
  p_entries jsonb,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role public.user_role;
  v_today date;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_entry_count integer;
  v_roster_count integer;
  v_duplicate_count integer;
  v_invalid_count integer;
  v_entry jsonb;
  v_student_id uuid;
  v_status public.attendance_status;
  v_existing public.attendance%rowtype;
  v_attendance_id uuid;
  v_created integer := 0;
  v_corrected integer := 0;
  v_changed integer := 0;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in.' using errcode = '42501';
  end if;

  v_role := public.auth_role();
  if v_role is null then
    raise exception 'Your account is inactive or not linked to a school record.' using errcode = '42501';
  end if;

  if not public.is_admin() and v_role <> 'teacher' then
    raise exception 'Only teachers, the Principal or an Admin can save attendance.' using errcode = '42501';
  end if;

  if not public.is_admin() and not public.is_teacher_assigned(p_class_id, null) then
    raise exception 'You are not assigned to this class.' using errcode = '42501';
  end if;

  v_today := public.school_today();

  if p_attendance_date > v_today then
    raise exception 'Attendance cannot be saved for a future date.';
  end if;

  if p_attendance_date < v_today then
    if not public.is_admin() then
      raise exception 'Only the Principal or Admin can record or correct attendance for a previous day.';
    end if;
    if v_reason is null then
      raise exception 'A correction reason is required when recording or changing attendance for a previous day.';
    end if;
  end if;

  if p_entries is null or jsonb_typeof(p_entries) <> 'array' then
    raise exception 'Attendance entries must be a list.';
  end if;

  select count(*) into v_entry_count from jsonb_array_elements(p_entries) e;
  select count(*) into v_roster_count
  from public.students s
  where s.class_id = p_class_id and s.is_active;

  if v_roster_count = 0 then
    raise exception 'There are no active students in this class.';
  end if;

  if v_entry_count <> v_roster_count then
    raise exception 'Attendance is incomplete. Mark every active student in the class before saving.';
  end if;

  select count(*) - count(distinct e ->> 'student_id')
    into v_duplicate_count
  from jsonb_array_elements(p_entries) e;

  if v_duplicate_count > 0 then
    raise exception 'The attendance list contains the same student more than once.';
  end if;

  select count(*) into v_invalid_count
  from jsonb_array_elements(p_entries) e
  left join public.students s on s.id::text = e ->> 'student_id'
  where s.id is null
     or s.class_id <> p_class_id
     or not s.is_active
     or coalesce(e ->> 'status', '') not in ('present', 'absent');

  if v_invalid_count > 0 then
    raise exception 'The attendance list contains a student who is not in this class or an invalid status.';
  end if;

  for v_entry in select * from jsonb_array_elements(p_entries) e
  loop
    v_student_id := (v_entry ->> 'student_id')::uuid;
    v_status := (v_entry ->> 'status')::public.attendance_status;

    select * into v_existing
    from public.attendance a
    where a.student_id = v_student_id
      and a.attendance_date = p_attendance_date
    for update;

    if found then
      if v_existing.status <> v_status then
        update public.attendance
        set status = v_status,
            class_id = p_class_id,
            updated_by = auth.uid(),
            updated_at = now(),
            correction_reason = case
              when p_attendance_date < v_today then v_reason
              else v_existing.correction_reason
            end
        where id = v_existing.id;

        insert into public.attendance_audit (
          attendance_id, student_id, class_id, attendance_date,
          action, old_status, new_status, changed_by, reason
        ) values (
          v_existing.id, v_student_id, p_class_id, p_attendance_date,
          'corrected', v_existing.status, v_status, auth.uid(), v_reason
        );

        v_corrected := v_corrected + 1;
        v_changed := v_changed + 1;
      end if;
    else
      insert into public.attendance (
        student_id, class_id, attendance_date, status,
        marked_by, marked_at, updated_by, updated_at, correction_reason
      ) values (
        v_student_id, p_class_id, p_attendance_date, v_status,
        auth.uid(), now(), auth.uid(), now(),
        case when p_attendance_date < v_today then v_reason else null end
      )
      returning id into v_attendance_id;

      insert into public.attendance_audit (
        attendance_id, student_id, class_id, attendance_date,
        action, old_status, new_status, changed_by, reason
      ) values (
        v_attendance_id, v_student_id, p_class_id, p_attendance_date,
        'created', null, v_status, auth.uid(), v_reason
      );

      v_created := v_created + 1;
      v_changed := v_changed + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'saved', v_changed,
    'created', v_created,
    'corrected', v_corrected,
    'total', v_roster_count
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Marks
-- ---------------------------------------------------------------------------
create or replace function public.save_marks(
  p_exam_id uuid,
  p_subject_id uuid,
  p_entries jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role public.user_role;
  v_exam_class uuid;
  v_is_published boolean;
  v_max numeric(7, 2);
  v_entry_count integer;
  v_duplicate_count integer;
  v_invalid_count integer;
  v_entry jsonb;
  v_student_id uuid;
  v_marks numeric(7, 2);
  v_existing public.marks%rowtype;
  v_marks_id uuid;
  v_created integer := 0;
  v_corrected integer := 0;
  v_unchanged integer := 0;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in.' using errcode = '42501';
  end if;

  v_role := public.auth_role();
  if v_role is null then
    raise exception 'Your account is inactive or not linked to a school record.' using errcode = '42501';
  end if;

  if not public.is_admin() and v_role <> 'teacher' then
    raise exception 'Only teachers, the Principal or an Admin can save marks.' using errcode = '42501';
  end if;

  select e.class_id, e.is_published
    into v_exam_class, v_is_published
  from public.exams e
  where e.id = p_exam_id;

  if not found then
    raise exception 'The exam does not exist.';
  end if;

  if not public.is_admin() then
    if not public.is_teacher_assigned(v_exam_class, p_subject_id) then
      raise exception 'You are not assigned to this class and subject.' using errcode = '42501';
    end if;
    if v_is_published then
      raise exception 'Results for this exam have been published. Ask the Principal or Admin to correct marks.';
    end if;
  end if;

  select es.max_marks into v_max
  from public.exam_subjects es
  where es.exam_id = p_exam_id and es.subject_id = p_subject_id;

  if not found then
    raise exception 'This subject is not configured for the selected exam.';
  end if;

  if p_entries is null or jsonb_typeof(p_entries) <> 'array' then
    raise exception 'Marks entries must be a list.';
  end if;

  select count(*) into v_entry_count from jsonb_array_elements(p_entries) e;
  if v_entry_count = 0 then
    raise exception 'Enter at least one mark before saving.';
  end if;

  select count(*) - count(distinct e ->> 'student_id')
    into v_duplicate_count
  from jsonb_array_elements(p_entries) e;

  if v_duplicate_count > 0 then
    raise exception 'The marks list contains the same student more than once.';
  end if;

  select count(*) into v_invalid_count
  from jsonb_array_elements(p_entries) e
  left join public.students s on s.id::text = e ->> 'student_id'
  where s.id is null
     or s.class_id <> v_exam_class
     or not s.is_active
     or jsonb_typeof(e -> 'marks') <> 'number';

  if v_invalid_count > 0 then
    raise exception 'The marks list contains a student outside this class or a mark that is not numeric.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_entries) e
    where (e ->> 'marks')::numeric < 0
       or (e ->> 'marks')::numeric > v_max
       or (e ->> 'marks')::numeric <> round((e ->> 'marks')::numeric, 2)
  ) then
    raise exception 'Every mark must be between 0 and % and can have at most two decimal places.', v_max;
  end if;

  for v_entry in select * from jsonb_array_elements(p_entries) e
  loop
    v_student_id := (v_entry ->> 'student_id')::uuid;
    v_marks := (v_entry ->> 'marks')::numeric(7, 2);

    select * into v_existing
    from public.marks m
    where m.exam_id = p_exam_id
      and m.subject_id = p_subject_id
      and m.student_id = v_student_id
    for update;

    if found then
      if v_existing.marks <> v_marks then
        update public.marks
        set marks = v_marks,
            updated_by = auth.uid(),
            updated_at = now()
        where id = v_existing.id;

        insert into public.marks_audit (
          marks_id, exam_id, subject_id, student_id,
          action, old_marks, new_marks, changed_by
        ) values (
          v_existing.id, p_exam_id, p_subject_id, v_student_id,
          'corrected', v_existing.marks, v_marks, auth.uid()
        );

        v_corrected := v_corrected + 1;
      else
        v_unchanged := v_unchanged + 1;
      end if;
    else
      insert into public.marks (
        exam_id, subject_id, student_id, marks,
        entered_by, entered_at, updated_by, updated_at
      ) values (
        p_exam_id, p_subject_id, v_student_id, v_marks,
        auth.uid(), now(), auth.uid(), now()
      )
      returning id into v_marks_id;

      insert into public.marks_audit (
        marks_id, exam_id, subject_id, student_id,
        action, old_marks, new_marks, changed_by
      ) values (
        v_marks_id, p_exam_id, p_subject_id, v_student_id,
        'created', null, v_marks, auth.uid()
      );

      v_created := v_created + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'saved', v_created + v_corrected,
    'created', v_created,
    'corrected', v_corrected,
    'unchanged', v_unchanged
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Student report card
-- Returns only published exams for the signed-in student's own class.
-- Total and percentage use configured maxima. Incomplete exams are flagged
-- and must not be presented as final.
-- ---------------------------------------------------------------------------
create or replace function public.get_my_results()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_student_id uuid;
  v_class_id uuid;
  v_results jsonb;
begin
  v_student_id := public.current_student_id();

  if v_student_id is null then
    raise exception 'This report card is only available to a signed-in student.' using errcode = '42501';
  end if;

  select s.class_id into v_class_id
  from public.students s
  where s.id = v_student_id;

  select coalesce(jsonb_agg(result order by result.exam_date desc, result.exam_name), '[]'::jsonb)
  into v_results
  from (
    select
      e.id as exam_id,
      e.name as exam_name,
      e.exam_date,
      e.published_at,
      jsonb_agg(
        jsonb_build_object(
          'subject_id', sub.id,
          'subject_name', sub.name,
          'subject_code', sub.code,
          'max_marks', es.max_marks,
          'marks_obtained', m.marks,
          'status', case when m.id is null then 'missing' else 'entered' end
        )
        order by sub.name
      ) as subjects,
      coalesce(sum(m.marks), 0) as total_obtained,
      coalesce(sum(es.max_marks) filter (where m.id is not null), 0) as total_max_entered,
      sum(es.max_marks) as total_max_configured,
      count(*) filter (where m.id is null) as missing_count,
      count(*) as subject_count,
      case
        when coalesce(sum(es.max_marks) filter (where m.id is not null), 0) > 0
        then round(
          coalesce(sum(m.marks), 0)
          / (sum(es.max_marks) filter (where m.id is not null))
          * 100,
          2
        )
        else null
      end as percentage,
      (count(*) filter (where m.id is null) = 0) as is_complete
    from public.exams e
    join public.exam_subjects es on es.exam_id = e.id
    join public.subjects sub on sub.id = es.subject_id
    left join public.marks m
      on m.exam_id = e.id
      and m.subject_id = es.subject_id
      and m.student_id = v_student_id
    where e.class_id = v_class_id
      and e.is_published
    group by e.id, e.name, e.exam_date, e.published_at
  ) result;

  return coalesce(v_results, '[]'::jsonb);
end;
$$;

revoke all on function public.save_attendance(uuid, date, jsonb, text) from public, anon;
revoke all on function public.save_marks(uuid, uuid, jsonb) from public, anon;
revoke all on function public.get_my_results() from public, anon;

grant execute on function public.save_attendance(uuid, date, jsonb, text) to authenticated;
grant execute on function public.save_marks(uuid, uuid, jsonb) to authenticated;
grant execute on function public.get_my_results() to authenticated;

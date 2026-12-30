-- ===========================================================================
-- FICTIONAL DEVELOPMENT SEED — NOT PRODUCTION DATA
-- ===========================================================================
-- Every person below is invented for interface testing. None of these records
-- has a login account. NEVER run this against a school's real database.
-- This file is not run automatically by Supabase migrations.
--
-- Run manually only in a development project after the migrations:
--   Supabase Dashboard -> SQL Editor -> paste and run.
-- ===========================================================================

do $$
declare
  v_class_id uuid;
  v_math uuid;
  v_science uuid;
  v_english uuid;
  v_teacher_a uuid;
  v_teacher_b uuid;
  v_exam_id uuid;
  v_student record;
  i integer := 0;
begin
  if exists (select 1 from public.students) then
    raise exception 'Dev seed skipped: student records already exist.';
  end if;

  insert into public.classes (name, section, academic_year)
  values ('Pilot Class 6', 'A', '2026-27')
  returning id into v_class_id;

  insert into public.subjects (name, code) values
    ('Mathematics', 'MATH'),
    ('Science', 'SCI'),
    ('English', 'ENG');

  select id into v_math from public.subjects where code = 'MATH';
  select id into v_science from public.subjects where code = 'SCI';
  select id into v_english from public.subjects where code = 'ENG';

  insert into public.staff (school_id, full_name, role) values
    ('DEV-T001', 'Fictional Teacher Rao', 'teacher'),
    ('DEV-T002', 'Fictional Teacher Iyer', 'teacher');

  select id into v_teacher_a from public.staff where school_id = 'DEV-T001';
  select id into v_teacher_b from public.staff where school_id = 'DEV-T002';

  insert into public.teacher_assignments (teacher_id, class_id, subject_id) values
    (v_teacher_a, v_class_id, v_math),
    (v_teacher_a, v_class_id, v_science),
    (v_teacher_b, v_class_id, v_english);

  insert into public.exams (class_id, name, exam_date)
  values (v_class_id, 'Fictional Unit Test 1', current_date)
  returning id into v_exam_id;

  insert into public.exam_subjects (exam_id, subject_id, max_marks) values
    (v_exam_id, v_math, 50),
    (v_exam_id, v_science, 50),
    (v_exam_id, v_english, 50);

  for v_student in
    select * from (values
      ('Fictional Student One',   'DEV-S001'),
      ('Fictional Student Two',   'DEV-S002'),
      ('Fictional Student Three', 'DEV-S003'),
      ('Fictional Student Four',  'DEV-S004'),
      ('Fictional Student Five',  'DEV-S005')
    ) as t(full_name, school_id)
  loop
    i := i + 1;
    insert into public.students (
      school_id, full_name, class_id,
      guardian_name, guardian_relationship, guardian_phone
    ) values (
      v_student.school_id,
      v_student.full_name,
      v_class_id,
      'Fictional Guardian ' || i,
      'Guardian',
      '000000000' || i
    );
  end loop;

  update public.school_settings set school_name = 'Fictional Development School' where id = true;

  raise notice 'Fictional development seed loaded. No login accounts were created.';
end;
$$;

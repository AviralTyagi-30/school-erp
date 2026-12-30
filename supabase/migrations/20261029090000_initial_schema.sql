-- School ERP — first release schema
-- One school, one pilot class. Run this migration before the RLS and RPC files.

create extension if not exists pgcrypto;

create type public.user_role as enum ('student', 'teacher', 'principal', 'admin');
create type public.attendance_status as enum ('present', 'absent');

-- ---------------------------------------------------------------------------
-- School settings (single row)
-- ---------------------------------------------------------------------------
create table public.school_settings (
  id boolean primary key default true,
  school_name text,
  school_timezone text not null default 'Asia/Kolkata',
  updated_at timestamptz not null default now(),
  constraint school_settings_single_row check (id is true)
);

insert into public.school_settings (id) values (true);

-- ---------------------------------------------------------------------------
-- Academic records
-- ---------------------------------------------------------------------------
create table public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  section text not null default 'A',
  academic_year text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint classes_name_length check (char_length(btrim(name)) between 1 and 60),
  constraint classes_section_length check (char_length(btrim(section)) between 1 and 20),
  constraint classes_year_length check (char_length(btrim(academic_year)) between 4 and 20),
  constraint classes_name_section_year_key unique (name, section, academic_year)
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subjects_name_length check (char_length(btrim(name)) between 1 and 60),
  constraint subjects_code_format check (code = upper(code) and code ~ '^[A-Z0-9][A-Z0-9_-]{0,19}$'),
  constraint subjects_code_key unique (code)
);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  school_id text not null,
  full_name text not null,
  class_id uuid not null references public.classes (id) on delete restrict,
  guardian_name text not null,
  guardian_relationship text not null,
  guardian_phone text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint students_school_id_format check (
    school_id = upper(school_id) and school_id ~ '^[A-Z0-9][A-Z0-9_-]{3,19}$'
  ),
  constraint students_school_id_key unique (school_id),
  constraint students_full_name_length check (char_length(btrim(full_name)) between 2 and 120),
  constraint students_guardian_name_length check (char_length(btrim(guardian_name)) between 2 and 120),
  constraint students_guardian_relationship_length check (
    char_length(btrim(guardian_relationship)) between 2 and 40
  ),
  constraint students_guardian_phone_format check (guardian_phone ~ '^[0-9+() -]{6,20}$')
);

create table public.staff (
  id uuid primary key default gen_random_uuid(),
  school_id text not null,
  full_name text not null,
  role public.user_role not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint staff_school_id_format check (
    school_id = upper(school_id) and school_id ~ '^[A-Z0-9][A-Z0-9_-]{3,19}$'
  ),
  constraint staff_school_id_key unique (school_id),
  constraint staff_full_name_length check (char_length(btrim(full_name)) between 2 and 120),
  constraint staff_role_not_student check (role <> 'student')
);

-- One profile per Supabase Auth user, linked to exactly one school record.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null,
  student_id uuid unique references public.students (id) on delete restrict,
  staff_id uuid unique references public.staff (id) on delete restrict,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_link_matches_role check (
    (role = 'student' and student_id is not null and staff_id is null)
    or (role <> 'student' and staff_id is not null and student_id is null)
  )
);

create table public.teacher_assignments (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.staff (id) on delete restrict,
  class_id uuid not null references public.classes (id) on delete restrict,
  subject_id uuid not null references public.subjects (id) on delete restrict,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint teacher_assignments_key unique (teacher_id, class_id, subject_id)
);

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete restrict,
  name text not null,
  exam_date date not null,
  is_published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint exams_name_length check (char_length(btrim(name)) between 1 and 100),
  constraint exams_name_class_key unique (class_id, name),
  constraint exams_published_at_consistent check (
    (is_published and published_at is not null) or (not is_published and published_at is null)
  )
);

create table public.exam_subjects (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams (id) on delete restrict,
  subject_id uuid not null references public.subjects (id) on delete restrict,
  max_marks numeric(7, 2) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint exam_subjects_max_marks_range check (max_marks > 0 and max_marks <= 1000),
  constraint exam_subjects_exam_subject_key unique (exam_id, subject_id)
);

-- ---------------------------------------------------------------------------
-- Daily records
-- ---------------------------------------------------------------------------
create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students (id) on delete restrict,
  class_id uuid not null references public.classes (id) on delete restrict,
  attendance_date date not null,
  status public.attendance_status not null,
  marked_by uuid not null references public.profiles (id) on delete restrict,
  marked_at timestamptz not null default now(),
  updated_by uuid not null references public.profiles (id) on delete restrict,
  updated_at timestamptz not null default now(),
  correction_reason text,
  constraint attendance_student_date_key unique (student_id, attendance_date)
);

create table public.marks (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams (id) on delete restrict,
  subject_id uuid not null references public.subjects (id) on delete restrict,
  student_id uuid not null references public.students (id) on delete restrict,
  marks numeric(7, 2) not null,
  entered_by uuid not null references public.profiles (id) on delete restrict,
  entered_at timestamptz not null default now(),
  updated_by uuid not null references public.profiles (id) on delete restrict,
  updated_at timestamptz not null default now(),
  constraint marks_value_not_negative check (marks >= 0),
  constraint marks_exam_subject_student_key unique (exam_id, subject_id, student_id)
);

-- ---------------------------------------------------------------------------
-- Append-only audit trail. Written only by trusted database functions.
-- ---------------------------------------------------------------------------
create table public.attendance_audit (
  id bigint generated always as identity primary key,
  attendance_id uuid not null,
  student_id uuid not null,
  class_id uuid not null,
  attendance_date date not null,
  action text not null,
  old_status public.attendance_status,
  new_status public.attendance_status not null,
  changed_by uuid not null references public.profiles (id) on delete restrict,
  changed_at timestamptz not null default now(),
  reason text,
  constraint attendance_audit_action check (action in ('created', 'corrected'))
);

create table public.marks_audit (
  id bigint generated always as identity primary key,
  marks_id uuid not null,
  exam_id uuid not null,
  subject_id uuid not null,
  student_id uuid not null,
  action text not null,
  old_marks numeric(7, 2),
  new_marks numeric(7, 2) not null,
  changed_by uuid not null references public.profiles (id) on delete restrict,
  changed_at timestamptz not null default now(),
  reason text,
  constraint marks_audit_action check (action in ('created', 'corrected'))
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
create index students_class_id_idx on public.students (class_id);
create index students_active_idx on public.students (is_active);
create index staff_role_idx on public.staff (role);
create index teacher_assignments_teacher_idx on public.teacher_assignments (teacher_id);
create index teacher_assignments_class_idx on public.teacher_assignments (class_id);
create index exams_class_id_idx on public.exams (class_id);
create index exam_subjects_exam_idx on public.exam_subjects (exam_id);
create index attendance_class_date_idx on public.attendance (class_id, attendance_date);
create index attendance_student_idx on public.attendance (student_id);
create index marks_exam_subject_idx on public.marks (exam_id, subject_id);
create index marks_student_idx on public.marks (student_id);
create index attendance_audit_date_idx on public.attendance_audit (attendance_date);
create index marks_audit_changed_at_idx on public.marks_audit (changed_at);

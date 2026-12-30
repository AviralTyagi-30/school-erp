export type UserRole = "student" | "teacher" | "principal" | "admin";
export type StaffRole = "teacher" | "principal" | "admin";
export type AttendanceStatus = "present" | "absent";

export interface SchoolClass {
  id: string;
  name: string;
  section: string;
  academic_year: string;
  is_active: boolean;
}

export interface Subject {
  id: string;
  name: string;
  code: string;
  is_active: boolean;
}

export interface Student {
  id: string;
  school_id: string;
  full_name: string;
  class_id: string;
  guardian_name: string;
  guardian_relationship: string;
  guardian_phone: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  classes?: SchoolClass | null;
}

export interface Staff {
  id: string;
  school_id: string;
  full_name: string;
  role: StaffRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProfileSummary {
  id: string;
  role: UserRole;
  is_active: boolean;
  student_id: string | null;
  staff_id: string | null;
}

export interface CurrentProfile {
  id: string;
  role: UserRole;
  is_active: boolean;
  student_id: string | null;
  staff_id: string | null;
  full_name: string;
  school_id: string;
  class_id: string | null;
}

export interface TeacherAssignment {
  id: string;
  teacher_id: string;
  class_id: string;
  subject_id: string;
  is_active: boolean;
  staff?: Pick<Staff, "full_name" | "school_id"> | null;
  classes?: SchoolClass | null;
  subjects?: Pick<Subject, "name" | "code"> | null;
}

export interface ExamSubject {
  id: string;
  exam_id: string;
  subject_id: string;
  max_marks: number;
  subjects?: Pick<Subject, "id" | "name" | "code"> | null;
}

export interface Exam {
  id: string;
  class_id: string;
  name: string;
  exam_date: string;
  is_published: boolean;
  published_at: string | null;
  classes?: SchoolClass | null;
  exam_subjects?: ExamSubject[];
}

export interface AttendanceRow {
  id: string;
  student_id: string;
  class_id: string;
  attendance_date: string;
  status: AttendanceStatus;
  marked_by: string;
  marked_at: string;
  updated_by: string;
  updated_at: string;
  correction_reason: string | null;
}

export interface MarkRow {
  id: string;
  exam_id: string;
  subject_id: string;
  student_id: string;
  marks: number;
  entered_by: string;
  entered_at: string;
  updated_by: string;
  updated_at: string;
}

export interface ResultSubject {
  subject_id: string;
  subject_name: string;
  subject_code: string;
  max_marks: number;
  marks_obtained: number | null;
  status: "entered" | "missing";
}

export interface StudentResult {
  exam_id: string;
  exam_name: string;
  exam_date: string;
  published_at: string;
  subjects: ResultSubject[];
  total_obtained: number;
  total_max_entered: number;
  total_max_configured: number;
  missing_count: number;
  subject_count: number;
  percentage: number | null;
  is_complete: boolean;
}

export interface AttendanceAuditView {
  id: number;
  attendance_date: string;
  action: "created" | "corrected";
  old_status: AttendanceStatus | null;
  new_status: AttendanceStatus;
  changed_at: string;
  reason: string | null;
  student_name: string;
  class_label: string;
  actor_name: string;
}

export interface MarksAuditView {
  id: number;
  action: "created" | "corrected";
  old_marks: number | null;
  new_marks: number;
  changed_at: string;
  reason: string | null;
  student_name: string;
  exam_name: string;
  subject_name: string;
  actor_name: string;
}

export interface AttendanceEntryInput {
  student_id: string;
  status: AttendanceStatus;
}

export interface MarkEntryInput {
  student_id: string;
  marks: number;
}

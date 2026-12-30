import { describeError } from "./errors";
import { todayIso, classLabel } from "./format";
import { getSupabase } from "./supabase";
import type {
  AttendanceAuditView,
  AttendanceEntryInput,
  AttendanceRow,
  CurrentProfile,
  Exam,
  MarkEntryInput,
  MarksAuditView,
  MarkRow,
  ProfileSummary,
  SchoolClass,
  Staff,
  StaffRole,
  Student,
  StudentResult,
  Subject,
  TeacherAssignment,
} from "./types";

function unwrap<T>(data: T | null, error: unknown): T {
  if (error) throw new Error(describeError(error));
  return data as T;
}

async function invokeFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabase().functions.invoke(name, { body });
  if (error) {
    let message = error.message;
    const context = (error as { context?: Response }).context;
    if (context && typeof context.json === "function") {
      try {
        const payload = (await context.json()) as { error?: string };
        if (typeof payload.error === "string" && payload.error.trim()) message = payload.error;
      } catch {
        // Keep the SDK error message when the function returned no JSON.
      }
    }
    throw new Error(describeError({ message }));
  }
  return data as T;
}

// ---------------------------------------------------------------------------
// Sign-in profile
// ---------------------------------------------------------------------------
type RawProfile = {
  id: string;
  role: CurrentProfile["role"];
  is_active: boolean;
  student_id: string | null;
  staff_id: string | null;
  students: { full_name: string; school_id: string; class_id: string } | null;
  staff: { full_name: string; school_id: string } | null;
};

export async function loadCurrentProfile(userId: string): Promise<CurrentProfile | null> {
  const { data, error } = await getSupabase()
    .from("profiles")
    .select(
      "id, role, is_active, student_id, staff_id, students(full_name, school_id, class_id), staff(full_name, school_id)",
    )
    .eq("id", userId)
    .maybeSingle();

  if (error) throw new Error(describeError(error));
  if (!data) return null;

  const raw = data as unknown as RawProfile;
  const linked = raw.role === "student" ? raw.students : raw.staff;
  if (!raw.is_active || !linked) return null;

  return {
    id: raw.id,
    role: raw.role,
    is_active: raw.is_active,
    student_id: raw.student_id,
    staff_id: raw.staff_id,
    full_name: linked.full_name,
    school_id: linked.school_id,
    class_id: raw.students?.class_id ?? null,
  };
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
export interface SchoolSettings {
  school_name: string | null;
  school_timezone: string;
}

export async function fetchSettings(): Promise<SchoolSettings> {
  const { data, error } = await getSupabase()
    .from("school_settings")
    .select("school_name, school_timezone")
    .eq("id", true)
    .single();
  return unwrap(data as SchoolSettings | null, error);
}

export async function updateSettings(input: {
  school_name: string;
  school_timezone: string;
}): Promise<void> {
  const { error } = await getSupabase()
    .from("school_settings")
    .update({
      school_name: input.school_name.trim() || null,
      school_timezone: input.school_timezone.trim(),
    })
    .eq("id", true);
  if (error) throw new Error(describeError(error));
}

// ---------------------------------------------------------------------------
// Classes and subjects
// ---------------------------------------------------------------------------
export async function fetchClasses(): Promise<SchoolClass[]> {
  const { data, error } = await getSupabase()
    .from("classes")
    .select("id, name, section, academic_year, is_active")
    .order("academic_year", { ascending: false })
    .order("name", { ascending: true });
  return unwrap((data ?? []) as SchoolClass[], error);
}

export async function createClass(input: {
  name: string;
  section: string;
  academic_year: string;
}): Promise<void> {
  const { error } = await getSupabase().from("classes").insert({
    name: input.name.trim(),
    section: input.section.trim(),
    academic_year: input.academic_year.trim(),
  });
  if (error) throw new Error(describeError(error));
}

export async function updateClass(
  id: string,
  input: { name: string; section: string; academic_year: string; is_active: boolean },
): Promise<void> {
  const { error } = await getSupabase()
    .from("classes")
    .update({
      name: input.name.trim(),
      section: input.section.trim(),
      academic_year: input.academic_year.trim(),
      is_active: input.is_active,
    })
    .eq("id", id);
  if (error) throw new Error(describeError(error));
}

export async function fetchSubjects(): Promise<Subject[]> {
  const { data, error } = await getSupabase()
    .from("subjects")
    .select("id, name, code, is_active")
    .order("name");
  return unwrap((data ?? []) as Subject[], error);
}

export async function createSubject(input: { name: string; code: string }): Promise<void> {
  const { error } = await getSupabase().from("subjects").insert({
    name: input.name.trim(),
    code: input.code.trim().toUpperCase(),
  });
  if (error) throw new Error(describeError(error));
}

export async function updateSubject(
  id: string,
  input: { name: string; code: string; is_active: boolean },
): Promise<void> {
  const { error } = await getSupabase()
    .from("subjects")
    .update({
      name: input.name.trim(),
      code: input.code.trim().toUpperCase(),
      is_active: input.is_active,
    })
    .eq("id", id);
  if (error) throw new Error(describeError(error));
}

// ---------------------------------------------------------------------------
// Students
// ---------------------------------------------------------------------------
export interface StudentInput {
  school_id: string;
  full_name: string;
  class_id: string;
  guardian_name: string;
  guardian_relationship: string;
  guardian_phone: string;
}

function studentPayload(input: StudentInput) {
  return {
    school_id: input.school_id.trim().toUpperCase(),
    full_name: input.full_name.trim(),
    class_id: input.class_id,
    guardian_name: input.guardian_name.trim(),
    guardian_relationship: input.guardian_relationship.trim(),
    guardian_phone: input.guardian_phone.trim(),
  };
}

export async function fetchStudents(): Promise<Student[]> {
  const { data, error } = await getSupabase()
    .from("students")
    .select(
      "id, school_id, full_name, class_id, guardian_name, guardian_relationship, guardian_phone, is_active, created_at, updated_at, classes(id, name, section, academic_year, is_active)",
    )
    .order("full_name");
  return unwrap((data ?? []) as unknown as Student[], error);
}

export async function createStudent(input: StudentInput): Promise<void> {
  const { error } = await getSupabase().from("students").insert(studentPayload(input));
  if (error) throw new Error(describeError(error));
}

export async function updateStudent(id: string, input: StudentInput): Promise<void> {
  const { error } = await getSupabase().from("students").update(studentPayload(input)).eq("id", id);
  if (error) throw new Error(describeError(error));
}

export async function setStudentActive(id: string, active: boolean): Promise<void> {
  const { error } = await getSupabase().from("students").update({ is_active: active }).eq("id", id);
  if (error) throw new Error(describeError(error));
}

// ---------------------------------------------------------------------------
// Staff
// ---------------------------------------------------------------------------
export interface StaffInput {
  school_id: string;
  full_name: string;
  role: StaffRole;
}

function staffPayload(input: StaffInput) {
  return {
    school_id: input.school_id.trim().toUpperCase(),
    full_name: input.full_name.trim(),
    role: input.role,
  };
}

export async function fetchStaff(): Promise<Staff[]> {
  const { data, error } = await getSupabase()
    .from("staff")
    .select("id, school_id, full_name, role, is_active, created_at, updated_at")
    .order("full_name");
  return unwrap((data ?? []) as Staff[], error);
}

export async function createStaff(input: StaffInput): Promise<void> {
  const { error } = await getSupabase().from("staff").insert(staffPayload(input));
  if (error) throw new Error(describeError(error));
}

export async function updateStaff(id: string, input: StaffInput): Promise<void> {
  const { error } = await getSupabase().from("staff").update(staffPayload(input)).eq("id", id);
  if (error) throw new Error(describeError(error));
}

export async function setStaffActive(id: string, active: boolean): Promise<void> {
  const { error } = await getSupabase().from("staff").update({ is_active: active }).eq("id", id);
  if (error) throw new Error(describeError(error));
}

export async function fetchProfiles(): Promise<ProfileSummary[]> {
  const { data, error } = await getSupabase()
    .from("profiles")
    .select("id, role, is_active, student_id, staff_id")
    .order("created_at");
  return unwrap((data ?? []) as ProfileSummary[], error);
}

export async function provisionAccount(
  kind: "student" | "staff",
  recordId: string,
  password: string,
): Promise<void> {
  await invokeFunction("provision-account", { kind, recordId, password });
}

export async function resetAccountPassword(
  kind: "student" | "staff",
  recordId: string,
  password: string,
): Promise<void> {
  await invokeFunction("reset-password", { kind, recordId, password });
}

// ---------------------------------------------------------------------------
// Teaching assignments
// ---------------------------------------------------------------------------
export async function fetchAssignments(activeOnly = true): Promise<TeacherAssignment[]> {
  let query = getSupabase()
    .from("teacher_assignments")
    .select(
      "id, teacher_id, class_id, subject_id, is_active, staff(full_name, school_id), classes(id, name, section, academic_year, is_active), subjects(name, code)",
    )
    .order("created_at");
  if (activeOnly) query = query.eq("is_active", true);
  const { data, error } = await query;
  return unwrap((data ?? []) as unknown as TeacherAssignment[], error);
}

export async function createAssignment(input: {
  teacher_id: string;
  class_id: string;
  subject_id: string;
}): Promise<void> {
  const { error } = await getSupabase()
    .from("teacher_assignments")
    .upsert(
      {
        teacher_id: input.teacher_id,
        class_id: input.class_id,
        subject_id: input.subject_id,
        is_active: true,
      },
      { onConflict: "teacher_id,class_id,subject_id" },
    );
  if (error) throw new Error(describeError(error));
}

export async function removeAssignment(id: string): Promise<void> {
  const { error } = await getSupabase()
    .from("teacher_assignments")
    .update({ is_active: false })
    .eq("id", id);
  if (error) throw new Error(describeError(error));
}

// ---------------------------------------------------------------------------
// Exams
// ---------------------------------------------------------------------------
export async function fetchExams(): Promise<Exam[]> {
  const { data, error } = await getSupabase()
    .from("exams")
    .select(
      "id, class_id, name, exam_date, is_published, published_at, classes(id, name, section, academic_year, is_active), exam_subjects(id, exam_id, subject_id, max_marks, subjects(id, name, code))",
    )
    .order("exam_date", { ascending: false });
  const exams = unwrap((data ?? []) as unknown as Exam[], error);
  return exams.map((exam) => ({
    ...exam,
    exam_subjects: [...(exam.exam_subjects ?? [])].sort((a, b) =>
      (a.subjects?.name ?? "").localeCompare(b.subjects?.name ?? ""),
    ),
  }));
}

export async function createExam(input: {
  class_id: string;
  name: string;
  exam_date: string;
}): Promise<void> {
  const { error } = await getSupabase().from("exams").insert({
    class_id: input.class_id,
    name: input.name.trim(),
    exam_date: input.exam_date,
  });
  if (error) throw new Error(describeError(error));
}

export async function updateExam(
  id: string,
  input: { name: string; exam_date: string },
): Promise<void> {
  const { error } = await getSupabase()
    .from("exams")
    .update({ name: input.name.trim(), exam_date: input.exam_date })
    .eq("id", id);
  if (error) throw new Error(describeError(error));
}

export async function setExamPublished(id: string, published: boolean): Promise<void> {
  const { error } = await getSupabase()
    .from("exams")
    .update({ is_published: published })
    .eq("id", id);
  if (error) throw new Error(describeError(error));
}

export async function addExamSubject(input: {
  exam_id: string;
  subject_id: string;
  max_marks: number;
}): Promise<void> {
  const { error } = await getSupabase().from("exam_subjects").insert(input);
  if (error) throw new Error(describeError(error));
}

export async function updateExamSubjectMax(id: string, maxMarks: number): Promise<void> {
  const { error } = await getSupabase()
    .from("exam_subjects")
    .update({ max_marks: maxMarks })
    .eq("id", id);
  if (error) throw new Error(describeError(error));
}

export async function deleteExamSubject(id: string): Promise<void> {
  const { error } = await getSupabase().from("exam_subjects").delete().eq("id", id);
  if (error) throw new Error(describeError(error));
}

// ---------------------------------------------------------------------------
// Attendance
// ---------------------------------------------------------------------------
export async function fetchClassRoster(classId: string): Promise<Student[]> {
  const { data, error } = await getSupabase()
    .from("students")
    .select(
      "id, school_id, full_name, class_id, guardian_name, guardian_relationship, guardian_phone, is_active, created_at, updated_at",
    )
    .eq("class_id", classId)
    .eq("is_active", true)
    .order("full_name");
  return unwrap((data ?? []) as Student[], error);
}

/** Today's date in the school's configured timezone, as decided by the database. */
export async function fetchSchoolToday(): Promise<string> {
  const { data, error } = await getSupabase().rpc("school_today");
  return unwrap(data as string, error);
}

export async function fetchAttendance(classId: string, date: string): Promise<AttendanceRow[]> {
  const { data, error } = await getSupabase()
    .from("attendance")
    .select(
      "id, student_id, class_id, attendance_date, status, marked_by, marked_at, updated_by, updated_at, correction_reason",
    )
    .eq("class_id", classId)
    .eq("attendance_date", date);
  return unwrap((data ?? []) as AttendanceRow[], error);
}

export async function saveAttendance(input: {
  classId: string;
  date: string;
  entries: AttendanceEntryInput[];
  reason?: string | null;
}): Promise<{ saved: number; created: number; corrected: number; total: number }> {
  const { data, error } = await getSupabase().rpc("save_attendance", {
    p_class_id: input.classId,
    p_attendance_date: input.date,
    p_entries: input.entries,
    p_reason: input.reason?.trim() || null,
  });
  return unwrap(
    data as { saved: number; created: number; corrected: number; total: number } | null,
    error,
  );
}

// ---------------------------------------------------------------------------
// Marks and results
// ---------------------------------------------------------------------------
export async function fetchMarks(examId: string, subjectId: string): Promise<MarkRow[]> {
  const { data, error } = await getSupabase()
    .from("marks")
    .select(
      "id, exam_id, subject_id, student_id, marks, entered_by, entered_at, updated_by, updated_at",
    )
    .eq("exam_id", examId)
    .eq("subject_id", subjectId);
  return unwrap((data ?? []) as MarkRow[], error);
}

export async function saveMarks(input: {
  examId: string;
  subjectId: string;
  entries: MarkEntryInput[];
}): Promise<{ saved: number; created: number; corrected: number; unchanged: number }> {
  const { data, error } = await getSupabase().rpc("save_marks", {
    p_exam_id: input.examId,
    p_subject_id: input.subjectId,
    p_entries: input.entries,
  });
  return unwrap(
    data as { saved: number; created: number; corrected: number; unchanged: number } | null,
    error,
  );
}

export async function getMyResults(): Promise<StudentResult[]> {
  const { data, error } = await getSupabase().rpc("get_my_results");
  const results = unwrap((data ?? []) as StudentResult[] | null, error);
  return results.map((result) => ({
    ...result,
    total_obtained: Number(result.total_obtained),
    total_max_entered: Number(result.total_max_entered),
    total_max_configured: Number(result.total_max_configured),
    percentage: result.percentage === null ? null : Number(result.percentage),
    subjects: result.subjects.map((subject) => ({
      ...subject,
      max_marks: Number(subject.max_marks),
      marks_obtained:
        subject.marks_obtained === null ? null : Number(subject.marks_obtained),
    })),
  }));
}

// ---------------------------------------------------------------------------
// Audit trail (admin only; teachers also see records for their own scope)
// ---------------------------------------------------------------------------
async function fetchActorNames(ids: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return {};
  const { data, error } = await getSupabase()
    .from("profiles")
    .select("id, staff(full_name), students(full_name)")
    .in("id", unique);
  if (error) return {};
  const map: Record<string, string> = {};
  for (const row of (data ?? []) as unknown as Array<{
    id: string;
    staff: { full_name: string } | null;
    students: { full_name: string } | null;
  }>) {
    map[row.id] = row.staff?.full_name ?? row.students?.full_name ?? "School office";
  }
  return map;
}

export async function fetchAttendanceAudit(limit = 100): Promise<AttendanceAuditView[]> {
  const { data, error } = await getSupabase()
    .from("attendance_audit")
    .select("*, students(full_name)")
    .order("changed_at", { ascending: false })
    .limit(limit);
  const rows = unwrap(
    (data ?? []) as unknown as Array<{
      id: number;
      attendance_date: string;
      class_id: string;
      action: "created" | "corrected";
      old_status: "present" | "absent" | null;
      new_status: "present" | "absent";
      changed_by: string;
      changed_at: string;
      reason: string | null;
      students: { full_name: string } | null;
    }>,
    error,
  );
  if (rows.length === 0) return [];

  const [classesResult, actors] = await Promise.all([
    getSupabase()
      .from("classes")
      .select("id, name, section, academic_year, is_active")
      .in("id", [...new Set(rows.map((row) => row.class_id))]),
    fetchActorNames(rows.map((row) => row.changed_by)),
  ]);
  if (classesResult.error) throw new Error(describeError(classesResult.error));
  const classes = (classesResult.data ?? []) as SchoolClass[];
  const classMap = new Map(
    classes.map((item) => [item.id, classLabel(item)]),
  );

  return rows.map((row) => ({
    id: row.id,
    attendance_date: row.attendance_date,
    action: row.action,
    old_status: row.old_status,
    new_status: row.new_status,
    changed_at: row.changed_at,
    reason: row.reason,
    student_name: row.students?.full_name ?? "Student",
    class_label: classMap.get(row.class_id) ?? "Class",
    actor_name: actors[row.changed_by] ?? "School office",
  }));
}

export async function fetchMarksAudit(limit = 100): Promise<MarksAuditView[]> {
  const { data, error } = await getSupabase()
    .from("marks_audit")
    .select("*")
    .order("changed_at", { ascending: false })
    .limit(limit);
  const rows = unwrap(
    (data ?? []) as unknown as Array<{
      id: number;
      exam_id: string;
      subject_id: string;
      student_id: string;
      action: "created" | "corrected";
      old_marks: number | null;
      new_marks: number;
      changed_by: string;
      changed_at: string;
      reason: string | null;
    }>,
    error,
  );
  if (rows.length === 0) return [];

  const [studentsResult, examsResult, subjectsResult, actors] = await Promise.all([
    getSupabase()
      .from("students")
      .select("id, full_name")
      .in("id", [...new Set(rows.map((row) => row.student_id))]),
    getSupabase()
      .from("exams")
      .select("id, name")
      .in("id", [...new Set(rows.map((row) => row.exam_id))]),
    getSupabase()
      .from("subjects")
      .select("id, name")
      .in("id", [...new Set(rows.map((row) => row.subject_id))]),
    fetchActorNames(rows.map((row) => row.changed_by)),
  ]);

  for (const result of [studentsResult, examsResult, subjectsResult]) {
    if (result.error) throw new Error(describeError(result.error));
  }

  const studentMap = new Map(
    ((studentsResult.data ?? []) as Array<{ id: string; full_name: string }>).map((row) => [
      row.id,
      row.full_name,
    ]),
  );
  const examMap = new Map(
    ((examsResult.data ?? []) as Array<{ id: string; name: string }>).map((row) => [
      row.id,
      row.name,
    ]),
  );
  const subjectMap = new Map(
    ((subjectsResult.data ?? []) as Array<{ id: string; name: string }>).map((row) => [
      row.id,
      row.name,
    ]),
  );

  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    old_marks: row.old_marks === null ? null : Number(row.old_marks),
    new_marks: Number(row.new_marks),
    changed_at: row.changed_at,
    reason: row.reason,
    student_name: studentMap.get(row.student_id) ?? "Student",
    exam_name: examMap.get(row.exam_id) ?? "Exam",
    subject_name: subjectMap.get(row.subject_id) ?? "Subject",
    actor_name: actors[row.changed_by] ?? "School office",
  }));
}

// ---------------------------------------------------------------------------
// Dashboard summaries
// ---------------------------------------------------------------------------
export interface AdminOverview {
  activeStudents: number;
  activeTeachers: number;
  activeClasses: number;
  attendanceToday: number;
  exams: number;
}

export async function fetchAdminOverview(): Promise<AdminOverview> {
  const supabase = getSupabase();
  const today = todayIso();
  const results = await Promise.all([
    supabase
      .from("students")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    supabase
      .from("staff")
      .select("id", { count: "exact", head: true })
      .eq("role", "teacher")
      .eq("is_active", true),
    supabase
      .from("classes")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    supabase
      .from("attendance")
      .select("id", { count: "exact", head: true })
      .eq("attendance_date", today),
    supabase.from("exams").select("id", { count: "exact", head: true }),
  ]);

  for (const result of results) {
    if (result.error) throw new Error(describeError(result.error));
  }

  return {
    activeStudents: results[0].count ?? 0,
    activeTeachers: results[1].count ?? 0,
    activeClasses: results[2].count ?? 0,
    attendanceToday: results[3].count ?? 0,
    exams: results[4].count ?? 0,
  };
}

export interface TeacherClassStatus {
  classInfo: SchoolClass;
  rosterCount: number;
  markedToday: number;
  subjects: string[];
}

export async function fetchTeacherOverview(): Promise<TeacherClassStatus[]> {
  const assignments = await fetchAssignments(true);
  const classMap = new Map<string, { classInfo: SchoolClass; subjects: Set<string> }>();
  for (const assignment of assignments) {
    if (!assignment.classes) continue;
    const current = classMap.get(assignment.class_id) ?? {
      classInfo: assignment.classes,
      subjects: new Set<string>(),
    };
    if (assignment.subjects?.name) current.subjects.add(assignment.subjects.name);
    classMap.set(assignment.class_id, current);
  }

  const today = todayIso();
  return Promise.all(
    [...classMap.values()].map(async ({ classInfo, subjects }) => {
      const [roster, saved] = await Promise.all([
        getSupabase()
          .from("students")
          .select("id", { count: "exact", head: true })
          .eq("class_id", classInfo.id)
          .eq("is_active", true),
        getSupabase()
          .from("attendance")
          .select("student_id", { count: "exact" })
          .eq("class_id", classInfo.id)
          .eq("attendance_date", today),
      ]);
      if (roster.error) throw new Error(describeError(roster.error));
      if (saved.error) throw new Error(describeError(saved.error));
      return {
        classInfo,
        rosterCount: roster.count ?? 0,
        markedToday: saved.data?.length ?? 0,
        subjects: [...subjects].sort(),
      };
    }),
  );
}

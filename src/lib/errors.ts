type ErrorLike = {
  message?: string;
  code?: string;
  details?: string;
  hint?: string;
};

const CONSTRAINT_MESSAGES: Record<string, string> = {
  students_school_id_key: "That School ID is already used by another student.",
  staff_school_id_key: "That School ID is already used by another staff member.",
  subjects_code_key: "That subject code is already in use.",
  classes_name_section_year_key: "A class with that name, section and academic year already exists.",
  exams_name_class_key: "An exam with that name already exists for this class.",
  exam_subjects_exam_subject_key: "That subject is already configured for this exam.",
  teacher_assignments_key: "This teacher is already assigned to that class and subject.",
  attendance_student_date_key: "Attendance for this student and date has already been saved.",
  marks_exam_subject_student_key: "Marks for this student, exam and subject have already been saved.",
  profiles_student_id_key: "This student already has a login account.",
  profiles_staff_id_key: "This staff member already has a login account.",
};

export function describeError(error: unknown): string {
  if (!error) return "Something went wrong. Please try again.";

  const value = error as ErrorLike;
  const message = value.message?.trim() ?? "";
  const constraint = Object.keys(CONSTRAINT_MESSAGES).find((name) => message.includes(name));

  if (constraint) return CONSTRAINT_MESSAGES[constraint];
  if (value.code === "23505") return "This record already exists. Check the values and try again.";
  if (value.code === "23503") {
    return "This record is linked to other school data and cannot be changed that way.";
  }
  if (value.code === "42501" || /row-level security|permission denied/i.test(message)) {
    return "Your account does not have permission to do that.";
  }
  if (/invalid login credentials/i.test(message)) {
    return "School ID or password is incorrect.";
  }
  if (/email not confirmed/i.test(message)) {
    return "This account is not confirmed. Contact the school office.";
  }
  if (/rate limit|too many requests/i.test(message) || value.code === "429") {
    return "Too many attempts. Wait a few minutes and try again.";
  }
  if (/jwt expired|session.*expired/i.test(message)) {
    return "Your session has expired. Sign in again.";
  }
  if (/failed to fetch|networkerror|network request failed/i.test(message)) {
    return "Could not reach the server. Check your internet connection and try again.";
  }
  if (/FunctionsFetchError|Failed to send a request to the Edge Function/i.test(message)) {
    return "Could not reach the school account service. Confirm the Edge Functions are deployed.";
  }
  if (/function.*does not exist|schema cache/i.test(message)) {
    return "The database is missing part of the School ERP setup. Apply all migrations in order.";
  }
  if (message) return message;
  return "Something went wrong. Please try again.";
}

export function friendlyLoginError(error: unknown): string {
  const message = (error as ErrorLike)?.message ?? "";
  if (/invalid login credentials/i.test(message)) return "School ID or password is incorrect.";
  if (/email not confirmed/i.test(message)) {
    return "This account is not confirmed. Ask the school office to check it.";
  }
  return describeError(error);
}

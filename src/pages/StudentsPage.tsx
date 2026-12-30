import { useMemo, useState, type FormEvent } from "react";
import { Alert } from "../components/Alert";
import { Badge } from "../components/Badge";
import { ConfirmDialog, Modal } from "../components/Modal";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, ErrorState, Loading } from "../components/States";
import { Icon } from "../components/Icon";
import {
  createStudent,
  fetchClasses,
  fetchProfiles,
  fetchStudents,
  provisionAccount,
  resetAccountPassword,
  setStudentActive,
  updateStudent,
  type StudentInput,
} from "../lib/api";
import { classLabel, initials, plural } from "../lib/format";
import { useToast } from "../lib/toast";
import type { ProfileSummary, SchoolClass, Student } from "../lib/types";
import { useAsyncData } from "../lib/useAsyncData";

type FieldErrors = Partial<Record<keyof StudentInput, string>>;

function validateStudent(input: StudentInput): FieldErrors {
  const errors: FieldErrors = {};
  const schoolId = input.school_id.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]{3,19}$/.test(schoolId)) {
    errors.school_id = "Use 4–20 letters, numbers, hyphens or underscores.";
  }
  if (input.full_name.trim().length < 2) errors.full_name = "Enter the student's full name.";
  if (!input.class_id) errors.class_id = "Choose a class.";
  if (input.guardian_name.trim().length < 2) {
    errors.guardian_name = "Enter the guardian or emergency contact name.";
  }
  if (input.guardian_relationship.trim().length < 2) {
    errors.guardian_relationship = "Enter the relationship, e.g. Mother or Uncle.";
  }
  if (!/^[0-9+() -]{6,20}$/.test(input.guardian_phone.trim())) {
    errors.guardian_phone = "Enter a phone number using digits, spaces, +, - or brackets.";
  }
  return errors;
}

function emptyForm(classes: SchoolClass[]): StudentInput {
  return {
    school_id: "",
    full_name: "",
    class_id: classes.find((item) => item.is_active)?.id ?? "",
    guardian_name: "",
    guardian_relationship: "",
    guardian_phone: "",
  };
}

export function StudentsPage() {
  const toast = useToast();
  const students = useAsyncData(
    () => Promise.all([fetchStudents(), fetchClasses(), fetchProfiles()]),
    [],
  );
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"active" | "all">("active");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [form, setForm] = useState<StudentInput>(emptyForm([]));
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusTarget, setStatusTarget] = useState<Student | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [accountTarget, setAccountTarget] = useState<Student | null>(null);
  const [accountMode, setAccountMode] = useState<"create" | "reset">("create");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [accountError, setAccountError] = useState<string | null>(null);
  const [accountBusy, setAccountBusy] = useState(false);

  const [studentRows, classes, profiles] = students.data ?? [[], [], []] as [
    Student[],
    SchoolClass[],
    ProfileSummary[],
  ];

  const profileByStudent = useMemo(() => {
    const map = new Map<string, ProfileSummary>();
    for (const profile of profiles) {
      if (profile.student_id) map.set(profile.student_id, profile);
    }
    return map;
  }, [profiles]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return studentRows.filter((student) => {
      if (statusFilter === "active" && !student.is_active) return false;
      if (!needle) return true;
      return (
        student.full_name.toLowerCase().includes(needle) ||
        student.school_id.toLowerCase().includes(needle) ||
        (student.classes?.name ?? "").toLowerCase().includes(needle)
      );
    });
  }, [studentRows, search, statusFilter]);

  function openAdd() {
    setEditing(null);
    setForm(emptyForm(classes));
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  function openEdit(student: Student) {
    setEditing(student);
    setForm({
      school_id: student.school_id,
      full_name: student.full_name,
      class_id: student.class_id,
      guardian_name: student.guardian_name,
      guardian_relationship: student.guardian_relationship,
      guardian_phone: student.guardian_phone,
    });
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  function setField<K extends keyof StudentInput>(key: K, value: StudentInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => ({ ...current, [key]: undefined }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const errors = validateStudent(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSaving(true);
    try {
      if (editing) {
        await updateStudent(editing.id, form);
        toast.success("Student record updated.");
      } else {
        await createStudent(form);
        toast.success("Student added to the pilot class.");
      }
      setFormOpen(false);
      students.reload();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not save the student.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus() {
    if (!statusTarget) return;
    const target = statusTarget;
    setStatusBusy(true);
    try {
      await setStudentActive(target.id, !target.is_active);
      toast.success(target.is_active ? "Student deactivated." : "Student reactivated.");
      setStatusTarget(null);
      students.reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the student.");
    } finally {
      setStatusBusy(false);
    }
  }

  function openAccount(student: Student, mode: "create" | "reset") {
    setAccountTarget(student);
    setAccountMode(mode);
    setPassword("");
    setConfirmPassword("");
    setAccountError(null);
  }

  async function submitAccount(event: FormEvent) {
    event.preventDefault();
    if (!accountTarget) return;
    setAccountError(null);

    if (password.length < 10) {
      setAccountError("Use a password of at least 10 characters.");
      return;
    }
    if (new TextEncoder().encode(password).length > 72) {
      setAccountError("Password must be 72 bytes or fewer.");
      return;
    }
    if (password !== confirmPassword) {
      setAccountError("The two passwords do not match.");
      return;
    }

    setAccountBusy(true);
    try {
      if (accountMode === "create") {
        await provisionAccount("student", accountTarget.id, password);
        toast.success("Login created. Share the School ID and temporary password in person.");
      } else {
        await resetAccountPassword("student", accountTarget.id, password);
        toast.success("Password changed. Share the new password in person.");
      }
      setPassword("");
      setConfirmPassword("");
      setAccountTarget(null);
      students.reload();
    } catch (error) {
      setAccountError(error instanceof Error ? error.message : "Could not update the login.");
    } finally {
      setAccountBusy(false);
    }
  }

  if (students.loading && !students.data) return <Loading label="Loading student records…" />;
  if (students.error) return <ErrorState message={students.error} onRetry={students.reload} />;

  const activeCount = studentRows.filter((student) => student.is_active).length;

  return (
    <>
      <PageHeader
        eyebrow="Student records"
        title="Students"
        description="Manage the pilot-class roster. Deactivation keeps history and stops access; records are not deleted."
        actions={
          <button
            type="button"
            className="btn btn-primary"
            onClick={openAdd}
            disabled={classes.length === 0}
          >
            <Icon name="plus" size={17} />
            Add student
          </button>
        }
      />

      {classes.length === 0 ? (
        <Alert kind="warning" title="Create a class first">
          Students must belong to a class. Open <strong>Academics</strong> to create the pilot class
          before adding students.
        </Alert>
      ) : null}

      <div className="toolbar">
        <div className="search-box">
          <Icon name="search" size={18} />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, School ID or class"
            aria-label="Search students"
          />
        </div>
        <label className="compact-select">
          <span>Show</span>
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as "active" | "all")}
          >
            <option value="active">Active students</option>
            <option value="all">All students</option>
          </select>
        </label>
        <span className="toolbar-count">
          {plural(activeCount, "active student")} · {studentRows.length} total
        </span>
      </div>

      {studentRows.length === 0 ? (
        <EmptyState
          icon="students"
          title="No students yet"
          description="Add the first student to the pilot class. Use fictional details during development only."
          action={
            classes.length > 0 ? (
              <button type="button" className="btn btn-primary" onClick={openAdd}>
                Add student
              </button>
            ) : undefined
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="search"
          title="No matching students"
          description="Try a different search term or show all students."
        />
      ) : (
        <div className="record-grid">
          {filtered.map((student) => {
            const profile = profileByStudent.get(student.id);
            return (
              <article className={`record-card${student.is_active ? "" : " record-inactive"}`} key={student.id}>
                <div className="record-head">
                  <span className="avatar">{initials(student.full_name)}</span>
                  <div className="record-title">
                    <h2>{student.full_name}</h2>
                    <p>{student.school_id}</p>
                  </div>
                  <div className="record-badges">
                    <Badge tone={student.is_active ? "success" : "danger"}>
                      {student.is_active ? "Active" : "Inactive"}
                    </Badge>
                    <Badge tone={profile ? "navy" : "neutral"}>
                      {profile ? "Login exists" : "No login"}
                    </Badge>
                  </div>
                </div>

                <dl className="record-details">
                  <div>
                    <dt>Class</dt>
                    <dd>
                      {student.classes
                        ? classLabel(student.classes)
                        : classes.find((item) => item.id === student.class_id)?.name ?? "—"}
                    </dd>
                  </div>
                  <div>
                    <dt>Guardian</dt>
                    <dd>
                      {student.guardian_name}
                      <span className="muted"> · {student.guardian_relationship}</span>
                    </dd>
                  </div>
                  <div>
                    <dt>Guardian phone</dt>
                    <dd>{student.guardian_phone}</dd>
                  </div>
                </dl>

                {!student.is_active ? (
                  <p className="record-note">
                    This record is inactive. The student&apos;s login, if any, cannot access school
                    data.
                  </p>
                ) : null}

                <div className="record-actions">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEdit(student)}>
                    <Icon name="edit" size={15} />
                    Edit
                  </button>
                  {student.is_active ? (
                    profile ? (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => openAccount(student, "reset")}
                      >
                        <Icon name="key" size={15} />
                        New password
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => openAccount(student, "create")}
                      >
                        <Icon name="key" size={15} />
                        Create login
                      </button>
                    )
                  ) : null}
                  <button
                    type="button"
                    className={`btn btn-sm ${student.is_active ? "btn-ghost-danger" : "btn-secondary"}`}
                    onClick={() => setStatusTarget(student)}
                  >
                    {student.is_active ? "Deactivate" : "Reactivate"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={formOpen}
        title={editing ? "Edit student" : "Add student"}
        description="Only information needed for the pilot class is collected."
        onClose={() => setFormOpen(false)}
        dismissible={!saving}
        size="large"
      >
        <form onSubmit={handleSubmit} noValidate>
          {formError ? <Alert kind="error">{formError}</Alert> : null}
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="student-school-id">School ID</label>
              <input
                id="student-school-id"
                value={form.school_id}
                onChange={(event) => setField("school_id", event.target.value.toUpperCase())}
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={20}
                aria-invalid={Boolean(fieldErrors.school_id)}
                aria-describedby={fieldErrors.school_id ? "student-school-id-error" : undefined}
              />
              {fieldErrors.school_id ? (
                <p className="field-error" id="student-school-id-error">
                  {fieldErrors.school_id}
                </p>
              ) : (
                <p className="field-hint">Permanent, uppercase, unique. Cannot contain spaces.</p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="student-name">Full name</label>
              <input
                id="student-name"
                value={form.full_name}
                onChange={(event) => setField("full_name", event.target.value)}
                autoComplete="off"
                aria-invalid={Boolean(fieldErrors.full_name)}
              />
              {fieldErrors.full_name ? <p className="field-error">{fieldErrors.full_name}</p> : null}
            </div>

            <div className="form-field form-span-2">
              <label htmlFor="student-class">Pilot class</label>
              <select
                id="student-class"
                value={form.class_id}
                onChange={(event) => setField("class_id", event.target.value)}
                aria-invalid={Boolean(fieldErrors.class_id)}
              >
                <option value="">Choose a class</option>
                {classes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {classLabel(item)}
                    {item.is_active ? "" : " — inactive"}
                  </option>
                ))}
              </select>
              {fieldErrors.class_id ? <p className="field-error">{fieldErrors.class_id}</p> : null}
            </div>

            <div className="form-field">
              <label htmlFor="guardian-name">Guardian / emergency contact</label>
              <input
                id="guardian-name"
                value={form.guardian_name}
                onChange={(event) => setField("guardian_name", event.target.value)}
                autoComplete="off"
                aria-invalid={Boolean(fieldErrors.guardian_name)}
              />
              {fieldErrors.guardian_name ? (
                <p className="field-error">{fieldErrors.guardian_name}</p>
              ) : null}
            </div>

            <div className="form-field">
              <label htmlFor="guardian-relationship">Relationship</label>
              <input
                id="guardian-relationship"
                value={form.guardian_relationship}
                onChange={(event) => setField("guardian_relationship", event.target.value)}
                placeholder="e.g. Mother"
                autoComplete="off"
                aria-invalid={Boolean(fieldErrors.guardian_relationship)}
              />
              {fieldErrors.guardian_relationship ? (
                <p className="field-error">{fieldErrors.guardian_relationship}</p>
              ) : null}
            </div>

            <div className="form-field">
              <label htmlFor="guardian-phone">Guardian phone</label>
              <input
                id="guardian-phone"
                value={form.guardian_phone}
                onChange={(event) => setField("guardian_phone", event.target.value)}
                inputMode="tel"
                autoComplete="off"
                aria-invalid={Boolean(fieldErrors.guardian_phone)}
              />
              {fieldErrors.guardian_phone ? (
                <p className="field-error">{fieldErrors.guardian_phone}</p>
              ) : null}
            </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <span className="spinner spinner-sm" aria-hidden="true" /> : null}
              {saving ? "Saving…" : editing ? "Save changes" : "Add student"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(accountTarget)}
        title={accountMode === "create" ? "Create student login" : "Set a new password"}
        description={
          accountTarget
            ? `${accountTarget.full_name} · ${accountTarget.school_id}`
            : undefined
        }
        onClose={() => setAccountTarget(null)}
        dismissible={!accountBusy}
      >
        <form onSubmit={submitAccount} noValidate>
          {accountError ? <Alert kind="error">{accountError}</Alert> : null}
          <Alert kind="info" title="No email is used">
            Sign-in uses School ID + password. The account is linked to this existing student record.
            Give the password to the student in person through the school&apos;s approved process; it
            is never emailed or stored by this website.
          </Alert>
          <div className="form-field">
            <label htmlFor="account-password">
              {accountMode === "create" ? "Temporary password" : "New password"}
            </label>
            <input
              id="account-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              minLength={10}
            />
            <p className="field-hint">At least 10 characters. Avoid names or obvious dates.</p>
          </div>
          <div className="form-field">
            <label htmlFor="account-password-confirm">Confirm password</label>
            <input
              id="account-password-confirm"
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
            />
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setAccountTarget(null)}
              disabled={accountBusy}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={accountBusy}>
              {accountBusy ? <span className="spinner spinner-sm" aria-hidden="true" /> : null}
              {accountBusy
                ? "Saving…"
                : accountMode === "create"
                  ? "Create login"
                  : "Set new password"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(statusTarget)}
        title={statusTarget?.is_active ? "Deactivate student?" : "Reactivate student?"}
        message={
          statusTarget ? (
            <>
              <p>
                <strong>{statusTarget.full_name}</strong> ({statusTarget.school_id}) will be{" "}
                {statusTarget.is_active ? "deactivated" : "reactivated"}.
              </p>
              {statusTarget.is_active ? (
                <p>
                  Historical attendance and marks are kept. If this student has a login, it will no
                  longer be able to access school data until the record is reactivated.
                </p>
              ) : null}
            </>
          ) : null
        }
        confirmLabel={statusTarget?.is_active ? "Deactivate" : "Reactivate"}
        tone={statusTarget?.is_active ? "danger" : "primary"}
        busy={statusBusy}
        onCancel={() => setStatusTarget(null)}
        onConfirm={() => void toggleStatus()}
      />
    </>
  );
}

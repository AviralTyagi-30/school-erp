import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Alert } from "../components/Alert";
import { Badge } from "../components/Badge";
import { ConfirmDialog, Modal } from "../components/Modal";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, ErrorState, Loading } from "../components/States";
import { Icon } from "../components/Icon";
import {
  createStaff,
  fetchAssignments,
  fetchClasses,
  fetchProfiles,
  fetchStaff,
  provisionAccount,
  resetAccountPassword,
  setStaffActive,
  updateStaff,
  type StaffInput,
} from "../lib/api";
import { classLabel, initials, plural, roleLabel } from "../lib/format";
import { useToast } from "../lib/toast";
import type {
  ProfileSummary,
  SchoolClass,
  Staff,
  TeacherAssignment,
} from "../lib/types";
import { useAsyncData } from "../lib/useAsyncData";

type FieldErrors = Partial<Record<keyof StaffInput, string>>;

function validateStaff(input: StaffInput): FieldErrors {
  const errors: FieldErrors = {};
  if (!/^[A-Z0-9][A-Z0-9_-]{3,19}$/.test(input.school_id.trim().toUpperCase())) {
    errors.school_id = "Use 4–20 letters, numbers, hyphens or underscores.";
  }
  if (input.full_name.trim().length < 2) errors.full_name = "Enter the staff member's full name.";
  if (!["teacher", "principal", "admin"].includes(input.role)) errors.role = "Choose a role.";
  return errors;
}

export function TeachersPage() {
  const toast = useToast();
  const records = useAsyncData(
    () =>
      Promise.all([fetchStaff(), fetchProfiles(), fetchAssignments(true), fetchClasses()]),
    [],
  );
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"active" | "all">("active");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Staff | null>(null);
  const [form, setForm] = useState<StaffInput>({
    school_id: "",
    full_name: "",
    role: "teacher",
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusTarget, setStatusTarget] = useState<Staff | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [accountTarget, setAccountTarget] = useState<Staff | null>(null);
  const [accountMode, setAccountMode] = useState<"create" | "reset">("create");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [accountError, setAccountError] = useState<string | null>(null);
  const [accountBusy, setAccountBusy] = useState(false);

  const [staff, profiles, assignments, classes] = records.data ?? ([[], [], [], []] as [
    Staff[],
    ProfileSummary[],
    TeacherAssignment[],
    SchoolClass[],
  ]);

  const profileByStaff = useMemo(() => {
    const map = new Map<string, ProfileSummary>();
    for (const profile of profiles) {
      if (profile.staff_id) map.set(profile.staff_id, profile);
    }
    return map;
  }, [profiles]);

  const assignmentsByTeacher = useMemo(() => {
    const map = new Map<string, TeacherAssignment[]>();
    for (const assignment of assignments) {
      const list = map.get(assignment.teacher_id) ?? [];
      list.push(assignment);
      map.set(assignment.teacher_id, list);
    }
    return map;
  }, [assignments]);

  const editingProfile = editing ? profileByStaff.get(editing.id) : undefined;

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return staff.filter((member) => {
      if (statusFilter === "active" && !member.is_active) return false;
      if (!needle) return true;
      return (
        member.full_name.toLowerCase().includes(needle) ||
        member.school_id.toLowerCase().includes(needle) ||
        roleLabel(member.role).toLowerCase().includes(needle)
      );
    });
  }, [staff, search, statusFilter]);

  function openAdd() {
    setEditing(null);
    setForm({ school_id: "", full_name: "", role: "teacher" });
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  function openEdit(member: Staff) {
    setEditing(member);
    setForm({ school_id: member.school_id, full_name: member.full_name, role: member.role });
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  function setField<K extends keyof StaffInput>(key: K, value: StaffInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => ({ ...current, [key]: undefined }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const errors = validateStaff(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSaving(true);
    try {
      if (editing) {
        await updateStaff(editing.id, form);
        toast.success("Staff record updated.");
      } else {
        await createStaff(form);
        toast.success("Staff record added.");
      }
      setFormOpen(false);
      records.reload();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not save the staff record.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus() {
    if (!statusTarget) return;
    const target = statusTarget;
    setStatusBusy(true);
    try {
      await setStaffActive(target.id, !target.is_active);
      toast.success(target.is_active ? "Staff member deactivated." : "Staff member reactivated.");
      setStatusTarget(null);
      records.reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the staff record.");
    } finally {
      setStatusBusy(false);
    }
  }

  function openAccount(member: Staff, mode: "create" | "reset") {
    setAccountTarget(member);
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
        await provisionAccount("staff", accountTarget.id, password);
        toast.success("Login created. Share the School ID and temporary password in person.");
      } else {
        await resetAccountPassword("staff", accountTarget.id, password);
        toast.success("Password changed. Share the new password in person.");
      }
      setPassword("");
      setConfirmPassword("");
      setAccountTarget(null);
      records.reload();
    } catch (error) {
      setAccountError(error instanceof Error ? error.message : "Could not update the login.");
    } finally {
      setAccountBusy(false);
    }
  }

  if (records.loading && !records.data) return <Loading label="Loading staff records…" />;
  if (records.error) return <ErrorState message={records.error} onRetry={records.reload} />;

  const activeCount = staff.filter((member) => member.is_active).length;
  const teachersWithoutAssignments = staff.filter(
    (member) =>
      member.role === "teacher" &&
      member.is_active &&
      (assignmentsByTeacher.get(member.id)?.length ?? 0) === 0,
  );

  return (
    <>
      <PageHeader
        eyebrow="Staff records"
        title="Teachers & staff"
        description="Manage staff records and school-issued logins. Assign teachers to classes and subjects under Academics."
        actions={
          <button type="button" className="btn btn-primary" onClick={openAdd}>
            <Icon name="plus" size={17} />
            Add staff
          </button>
        }
      />

      {teachersWithoutAssignments.length > 0 ? (
        <Alert kind="warning" title="Some teachers have no teaching assignment">
          {teachersWithoutAssignments.map((member) => member.full_name).join(", ")} cannot take
          attendance or enter marks until assigned to a class and subject.{" "}
          <Link to="/academics" className="text-link">
            Open Academics
          </Link>
          .
        </Alert>
      ) : null}

      <div className="toolbar">
        <div className="search-box">
          <Icon name="search" size={18} />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, School ID or role"
            aria-label="Search staff"
          />
        </div>
        <label className="compact-select">
          <span>Show</span>
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as "active" | "all")}
          >
            <option value="active">Active staff</option>
            <option value="all">All staff</option>
          </select>
        </label>
        <span className="toolbar-count">
          {plural(activeCount, "active staff member")} · {staff.length} total
        </span>
      </div>

      {staff.length === 0 ? (
        <EmptyState
          icon="teacher"
          title="No staff records yet"
          description="Add teacher records, then assign each teacher to a class and subject under Academics."
          action={
            <button type="button" className="btn btn-primary" onClick={openAdd}>
              Add staff
            </button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="search"
          title="No matching staff"
          description="Try another search or show all staff."
        />
      ) : (
        <div className="record-grid">
          {filtered.map((member) => {
            const profile = profileByStaff.get(member.id);
            const memberAssignments = assignmentsByTeacher.get(member.id) ?? [];
            return (
              <article className={`record-card${member.is_active ? "" : " record-inactive"}`} key={member.id}>
                <div className="record-head">
                  <span className="avatar">{initials(member.full_name)}</span>
                  <div className="record-title">
                    <h2>{member.full_name}</h2>
                    <p>{member.school_id}</p>
                  </div>
                  <div className="record-badges">
                    <Badge tone={member.role === "teacher" ? "navy" : "maroon"}>
                      {roleLabel(member.role)}
                    </Badge>
                    <Badge tone={member.is_active ? "success" : "danger"}>
                      {member.is_active ? "Active" : "Inactive"}
                    </Badge>
                    <Badge tone={profile ? "navy" : "neutral"}>
                      {profile ? "Login exists" : "No login"}
                    </Badge>
                  </div>
                </div>

                {member.role === "teacher" ? (
                  <div className="record-details record-details-single">
                    <div>
                      <dt>Teaching assignments</dt>
                      <dd>
                        {memberAssignments.length === 0 ? (
                          <span className="text-warning">Not assigned</span>
                        ) : (
                          <span className="assignment-lines">
                            {memberAssignments.map((assignment) => (
                              <span key={assignment.id}>
                                {assignment.subjects?.name ?? "Subject"} ·{" "}
                                {assignment.classes
                                  ? `${assignment.classes.name} ${assignment.classes.section}`
                                  : classes.find((item) => item.id === assignment.class_id)
                                    ? classLabel(
                                        classes.find((item) => item.id === assignment.class_id)!,
                                      )
                                    : "Class"}
                              </span>
                            ))}
                          </span>
                        )}
                      </dd>
                    </div>
                  </div>
                ) : null}

                {!member.is_active ? (
                  <p className="record-note">
                    This record is inactive. Any linked login cannot access school data.
                  </p>
                ) : null}

                <div className="record-actions">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEdit(member)}>
                    <Icon name="edit" size={15} />
                    Edit
                  </button>
                  {member.is_active ? (
                    profile ? (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => openAccount(member, "reset")}
                      >
                        <Icon name="key" size={15} />
                        New password
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => openAccount(member, "create")}
                      >
                        <Icon name="key" size={15} />
                        Create login
                      </button>
                    )
                  ) : null}
                  <button
                    type="button"
                    className={`btn btn-sm ${member.is_active ? "btn-ghost-danger" : "btn-secondary"}`}
                    onClick={() => setStatusTarget(member)}
                  >
                    {member.is_active ? "Deactivate" : "Reactivate"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={formOpen}
        title={editing ? "Edit staff record" : "Add staff record"}
        description="Staff IDs are permanent and must be unique."
        onClose={() => setFormOpen(false)}
        dismissible={!saving}
      >
        <form onSubmit={handleSubmit} noValidate>
          {formError ? <Alert kind="error">{formError}</Alert> : null}

          {editingProfile ? (
            <Alert kind="info" title="Role is locked">
              This staff member has a login account. Their role cannot be changed here while the
              account exists. This is enforced by the database.
            </Alert>
          ) : null}

          <div className="form-field">
            <label htmlFor="staff-school-id">School ID</label>
            <input
              id="staff-school-id"
              value={form.school_id}
              onChange={(event) => setField("school_id", event.target.value.toUpperCase())}
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={20}
              aria-invalid={Boolean(fieldErrors.school_id)}
            />
            {fieldErrors.school_id ? (
              <p className="field-error">{fieldErrors.school_id}</p>
            ) : (
              <p className="field-hint">Permanent, uppercase, unique. Used to sign in.</p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="staff-name">Full name</label>
            <input
              id="staff-name"
              value={form.full_name}
              onChange={(event) => setField("full_name", event.target.value)}
              autoComplete="off"
              aria-invalid={Boolean(fieldErrors.full_name)}
            />
            {fieldErrors.full_name ? <p className="field-error">{fieldErrors.full_name}</p> : null}
          </div>

          <div className="form-field">
            <label htmlFor="staff-role">Role</label>
            <select
              id="staff-role"
              value={form.role}
              onChange={(event) => setField("role", event.target.value as StaffInput["role"])}
              disabled={Boolean(editingProfile)}
            >
              <option value="teacher">Teacher</option>
              <option value="principal">Principal</option>
              <option value="admin">Office / Admin</option>
            </select>
            <p className="field-hint">
              Principal and Office/Admin have full administrative access in this release.
            </p>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <span className="spinner spinner-sm" aria-hidden="true" /> : null}
              {saving ? "Saving…" : editing ? "Save changes" : "Add staff"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(accountTarget)}
        title={accountMode === "create" ? "Create staff login" : "Set a new password"}
        description={
          accountTarget ? `${accountTarget.full_name} · ${accountTarget.school_id}` : undefined
        }
        onClose={() => setAccountTarget(null)}
        dismissible={!accountBusy}
      >
        <form onSubmit={submitAccount} noValidate>
          {accountError ? <Alert kind="error">{accountError}</Alert> : null}
          <Alert kind="info" title="No email is used">
            The login is linked to this staff record and uses the School ID as the sign-in name.
            Share the password in person through the school&apos;s approved process; it is not
            emailed or stored by this website.
          </Alert>
          <div className="form-field">
            <label htmlFor="staff-account-password">
              {accountMode === "create" ? "Temporary password" : "New password"}
            </label>
            <input
              id="staff-account-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              minLength={10}
            />
            <p className="field-hint">At least 10 characters. Avoid names or obvious dates.</p>
          </div>
          <div className="form-field">
            <label htmlFor="staff-account-confirm">Confirm password</label>
            <input
              id="staff-account-confirm"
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
              {accountBusy ? "Saving…" : accountMode === "create" ? "Create login" : "Set new password"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(statusTarget)}
        title={statusTarget?.is_active ? "Deactivate staff member?" : "Reactivate staff member?"}
        message={
          statusTarget ? (
            <>
              <p>
                <strong>{statusTarget.full_name}</strong> ({statusTarget.school_id}) will be{" "}
                {statusTarget.is_active ? "deactivated" : "reactivated"}.
              </p>
              {statusTarget.is_active ? (
                <p>
                  Their login will immediately lose access to school data. Existing attendance and
                  marks records remain in the audit trail.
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

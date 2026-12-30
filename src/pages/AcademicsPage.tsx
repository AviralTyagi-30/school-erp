import { useMemo, useState, type FormEvent } from "react";
import { Alert } from "../components/Alert";
import { Badge } from "../components/Badge";
import { ConfirmDialog, Modal } from "../components/Modal";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, ErrorState, Loading } from "../components/States";
import { Icon } from "../components/Icon";
import {
  createAssignment,
  createClass,
  createSubject,
  fetchAssignments,
  fetchClasses,
  fetchStaff,
  fetchSubjects,
  removeAssignment,
  updateClass,
  updateSubject,
} from "../lib/api";
import { classLabel } from "../lib/format";
import { useToast } from "../lib/toast";
import type { SchoolClass, Staff, Subject, TeacherAssignment } from "../lib/types";
import { useAsyncData } from "../lib/useAsyncData";

type Tab = "classes" | "subjects" | "assignments";

export function AcademicsPage() {
  const toast = useToast();
  const records = useAsyncData(
    () => Promise.all([fetchClasses(), fetchSubjects(), fetchStaff(), fetchAssignments(true)]),
    [],
  );
  const [tab, setTab] = useState<Tab>("classes");

  const [classOpen, setClassOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<SchoolClass | null>(null);
  const [classForm, setClassForm] = useState({ name: "", section: "A", academic_year: "" });
  const [classError, setClassError] = useState<string | null>(null);
  const [classSaving, setClassSaving] = useState(false);

  const [subjectOpen, setSubjectOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [subjectForm, setSubjectForm] = useState({ name: "", code: "" });
  const [subjectError, setSubjectError] = useState<string | null>(null);
  const [subjectSaving, setSubjectSaving] = useState(false);

  const [assignmentOpen, setAssignmentOpen] = useState(false);
  const [assignmentForm, setAssignmentForm] = useState({
    teacher_id: "",
    class_id: "",
    subject_id: "",
  });
  const [assignmentError, setAssignmentError] = useState<string | null>(null);
  const [assignmentSaving, setAssignmentSaving] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<TeacherAssignment | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);

  const [classes, subjects, staff, assignments] = records.data ?? ([[], [], [], []] as [
    SchoolClass[],
    Subject[],
    Staff[],
    TeacherAssignment[],
  ]);

  const teachers = useMemo(
    () => staff.filter((member) => member.role === "teacher" && member.is_active),
    [staff],
  );
  const activeClasses = useMemo(() => classes.filter((item) => item.is_active), [classes]);
  const activeSubjects = useMemo(() => subjects.filter((item) => item.is_active), [subjects]);

  function openAddClass() {
    setEditingClass(null);
    setClassForm({
      name: "",
      section: "A",
      academic_year: `${new Date().getFullYear()}-${String((new Date().getFullYear() + 1) % 100).padStart(2, "0")}`,
    });
    setClassError(null);
    setClassOpen(true);
  }

  function openEditClass(item: SchoolClass) {
    setEditingClass(item);
    setClassForm({
      name: item.name,
      section: item.section,
      academic_year: item.academic_year,
    });
    setClassError(null);
    setClassOpen(true);
  }

  async function submitClass(event: FormEvent) {
    event.preventDefault();
    setClassError(null);
    if (!classForm.name.trim() || !classForm.section.trim() || !classForm.academic_year.trim()) {
      setClassError("Name, section and academic year are required.");
      return;
    }
    setClassSaving(true);
    try {
      if (editingClass) {
        await updateClass(editingClass.id, {
          name: classForm.name,
          section: classForm.section,
          academic_year: classForm.academic_year,
          is_active: editingClass.is_active,
        });
        toast.success("Class updated.");
      } else {
        await createClass(classForm);
        toast.success("Class created.");
      }
      setClassOpen(false);
      records.reload();
    } catch (error) {
      setClassError(error instanceof Error ? error.message : "Could not save the class.");
    } finally {
      setClassSaving(false);
    }
  }

  function openAddSubject() {
    setEditingSubject(null);
    setSubjectForm({ name: "", code: "" });
    setSubjectError(null);
    setSubjectOpen(true);
  }

  function openEditSubject(item: Subject) {
    setEditingSubject(item);
    setSubjectForm({ name: item.name, code: item.code });
    setSubjectError(null);
    setSubjectOpen(true);
  }

  async function submitSubject(event: FormEvent) {
    event.preventDefault();
    setSubjectError(null);
    if (!subjectForm.name.trim()) {
      setSubjectError("Enter a subject name.");
      return;
    }
    if (!/^[A-Z0-9][A-Z0-9_-]{0,19}$/.test(subjectForm.code.trim().toUpperCase())) {
      setSubjectError("Use a subject code of 1–20 letters, numbers, hyphens or underscores.");
      return;
    }
    setSubjectSaving(true);
    try {
      if (editingSubject) {
        await updateSubject(editingSubject.id, {
          name: subjectForm.name,
          code: subjectForm.code,
          is_active: editingSubject.is_active,
        });
        toast.success("Subject updated.");
      } else {
        await createSubject(subjectForm);
        toast.success("Subject created.");
      }
      setSubjectOpen(false);
      records.reload();
    } catch (error) {
      setSubjectError(error instanceof Error ? error.message : "Could not save the subject.");
    } finally {
      setSubjectSaving(false);
    }
  }

  function openAssignment() {
    setAssignmentForm({
      teacher_id: teachers[0]?.id ?? "",
      class_id: activeClasses[0]?.id ?? "",
      subject_id: activeSubjects[0]?.id ?? "",
    });
    setAssignmentError(null);
    setAssignmentOpen(true);
  }

  async function submitAssignment(event: FormEvent) {
    event.preventDefault();
    setAssignmentError(null);
    if (!assignmentForm.teacher_id || !assignmentForm.class_id || !assignmentForm.subject_id) {
      setAssignmentError("Choose a teacher, class and subject.");
      return;
    }
    setAssignmentSaving(true);
    try {
      await createAssignment(assignmentForm);
      toast.success("Teaching assignment saved.");
      setAssignmentOpen(false);
      records.reload();
    } catch (error) {
      setAssignmentError(error instanceof Error ? error.message : "Could not save the assignment.");
    } finally {
      setAssignmentSaving(false);
    }
  }

  async function confirmRemove() {
    if (!removeTarget) return;
    setRemoveBusy(true);
    try {
      await removeAssignment(removeTarget.id);
      toast.success("Assignment removed. Historical records are unchanged.");
      setRemoveTarget(null);
      records.reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not remove the assignment.");
    } finally {
      setRemoveBusy(false);
    }
  }

  if (records.loading && !records.data) return <Loading label="Loading academic setup…" />;
  if (records.error) return <ErrorState message={records.error} onRetry={records.reload} />;

  return (
    <>
      <PageHeader
        eyebrow="Academic setup"
        title="Academics"
        description="Set up the pilot class, subjects and teacher-to-subject assignments. One teacher can be assigned to several subject and class pairs."
        actions={
          tab === "classes" ? (
            <button type="button" className="btn btn-primary" onClick={openAddClass}>
              <Icon name="plus" size={17} />
              Add class
            </button>
          ) : tab === "subjects" ? (
            <button type="button" className="btn btn-primary" onClick={openAddSubject}>
              <Icon name="plus" size={17} />
              Add subject
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={openAssignment}
              disabled={teachers.length === 0 || activeClasses.length === 0 || activeSubjects.length === 0}
            >
              <Icon name="plus" size={17} />
              Assign teacher
            </button>
          )
        }
      />

      <div className="tabs" role="tablist" aria-label="Academic setup sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "classes"}
          className={tab === "classes" ? "tab active" : "tab"
          }
          onClick={() => setTab("classes")}
        >
          Classes <span className="tab-count">{classes.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "subjects"}
          className={tab === "subjects" ? "tab active" : "tab"}
          onClick={() => setTab("subjects")}
        >
          Subjects <span className="tab-count">{subjects.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "assignments"}
          className={tab === "assignments" ? "tab active" : "tab"}
          onClick={() => setTab("assignments")}
        >
          Teaching assignments <span className="tab-count">{assignments.length}</span>
        </button>
      </div>

      {tab === "classes" ? (
        classes.length === 0 ? (
          <EmptyState
            icon="academics"
            title="No classes yet"
            description="Create the pilot class before adding students, attendance or exams."
            action={
              <button type="button" className="btn btn-primary" onClick={openAddClass}>
                Create pilot class
              </button>
            }
          />
        ) : (
          <div className="record-grid">
            {classes.map((item) => (
              <article className="record-card" key={item.id}>
                <div className="record-head">
                  <span className="avatar">
                    {(item.name.match(/\d+/)?.[0] ?? item.name.slice(0, 1)).toUpperCase()}
                    {item.section.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="record-title">
                    <h2>{item.name}</h2>
                    <p>
                      Section {item.section} · {item.academic_year}
                    </p>
                  </div>
                  <Badge tone={item.is_active ? "success" : "danger"}>
                    {item.is_active ? "Active" : "Inactive"}
                  </Badge>
                </div>
                <div className="record-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => openEditClass(item)}
                  >
                    <Icon name="edit" size={15} />
                    Edit class
                  </button>
                </div>
              </article>
            ))}
          </div>
        )
      ) : null}

      {tab === "subjects" ? (
        subjects.length === 0 ? (
          <EmptyState
            icon="exam"
            title="No subjects yet"
            description="Add the subjects taught in the pilot class, then assign teachers."
            action={
              <button type="button" className="btn btn-primary" onClick={openAddSubject}>
                Add subject
              </button>
            }
          />
        ) : (
          <div className="record-grid record-grid-compact">
            {subjects.map((item) => (
              <article className="record-card" key={item.id}>
                <div className="record-head">
                  <span className="subject-code">{item.code}</span>
                  <div className="record-title">
                    <h2>{item.name}</h2>
                    <p>Code {item.code}</p>
                  </div>
                  <Badge tone={item.is_active ? "success" : "danger"}>
                    {item.is_active ? "Active" : "Inactive"}
                  </Badge>
                </div>
                <div className="record-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => openEditSubject(item)}
                  >
                    <Icon name="edit" size={15} />
                    Edit subject
                  </button>
                </div>
              </article>
            ))}
          </div>
        )
      ) : null}

      {tab === "assignments" ? (
        <>
          {teachers.length === 0 ? (
            <Alert kind="warning" title="Add a teacher first">
              Teaching assignments can only be given to staff with the Teacher role. Add a teacher
              record first.
            </Alert>
          ) : activeClasses.length === 0 || activeSubjects.length === 0 ? (
            <Alert kind="warning" title="Set up classes and subjects first">
              A class and at least one subject are needed before a teacher can be assigned.
            </Alert>
          ) : null}

          {assignments.length === 0 ? (
            <EmptyState
              icon="teacher"
              title="No teaching assignments"
              description="Assign each teacher to the class and subject they are responsible for. This controls attendance and marks access."
              action={
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={openAssignment}
                  disabled={teachers.length === 0 || activeClasses.length === 0 || activeSubjects.length === 0}
                >
                  Assign teacher
                </button>
              }
            />
          ) : (
            <div className="panel table-panel">
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Teacher</th>
                      <th>Class</th>
                      <th>Subject</th>
                      <th className="align-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assignments.map((assignment) => (
                      <tr key={assignment.id}>
                        <td data-label="Teacher">
                          <strong>{assignment.staff?.full_name ?? "Teacher"}</strong>
                          <span className="table-sub">{assignment.staff?.school_id}</span>
                        </td>
                        <td data-label="Class">
                          {assignment.classes
                            ? classLabel(assignment.classes)
                            : classes.find((item) => item.id === assignment.class_id)?.name ?? "—"}
                        </td>
                        <td data-label="Subject">
                          {assignment.subjects?.name ?? "—"}
                          <span className="table-sub">{assignment.subjects?.code}</span>
                        </td>
                        <td data-label="Action" className="align-right">
                          <button
                            type="button"
                            className="btn btn-ghost-danger btn-sm"
                            onClick={() => setRemoveTarget(assignment)}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : null}

      <Modal
        open={classOpen}
        title={editingClass ? "Edit class" : "Add class"}
        description="The pilot release is intended for one class."
        onClose={() => setClassOpen(false)}
        dismissible={!classSaving}
      >
        <form onSubmit={submitClass} noValidate>
          {classError ? <Alert kind="error">{classError}</Alert> : null}
          <div className="form-field">
            <label htmlFor="class-name">Class name</label>
            <input
              id="class-name"
              value={classForm.name}
              onChange={(event) => setClassForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="e.g. Class 6"
            />
          </div>
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="class-section">Section</label>
              <input
                id="class-section"
                value={classForm.section}
                onChange={(event) =>
                  setClassForm((current) => ({ ...current, section: event.target.value }))
                }
                maxLength={20}
              />
            </div>
            <div className="form-field">
              <label htmlFor="class-year">Academic year</label>
              <input
                id="class-year"
                value={classForm.academic_year}
                onChange={(event) =>
                  setClassForm((current) => ({ ...current, academic_year: event.target.value }))
                }
                placeholder="2026-27"
                maxLength={20}
              />
            </div>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setClassOpen(false)} disabled={classSaving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={classSaving}>
              {classSaving ? <span className="spinner spinner-sm" aria-hidden="true" /> : null}
              {classSaving ? "Saving…" : editingClass ? "Save changes" : "Create class"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={subjectOpen}
        title={editingSubject ? "Edit subject" : "Add subject"}
        onClose={() => setSubjectOpen(false)}
        dismissible={!subjectSaving}
      >
        <form onSubmit={submitSubject} noValidate>
          {subjectError ? <Alert kind="error">{subjectError}</Alert> : null}
          <div className="form-field">
            <label htmlFor="subject-name">Subject name</label>
            <input
              id="subject-name"
              value={subjectForm.name}
              onChange={(event) =>
                setSubjectForm((current) => ({ ...current, name: event.target.value }))
              }
              placeholder="e.g. Mathematics"
            />
          </div>
          <div className="form-field">
            <label htmlFor="subject-code">Subject code</label>
            <input
              id="subject-code"
              value={subjectForm.code}
              onChange={(event) =>
                setSubjectForm((current) => ({ ...current, code: event.target.value.toUpperCase() }))
              }
              placeholder="e.g. MATH"
              maxLength={20}
            />
            <p className="field-hint">Short unique code, used on report cards.</p>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setSubjectOpen(false)} disabled={subjectSaving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={subjectSaving}>
              {subjectSaving ? <span className="spinner spinner-sm" aria-hidden="true" /> : null}
              {subjectSaving ? "Saving…" : editingSubject ? "Save changes" : "Add subject"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={assignmentOpen}
        title="Assign teacher"
        description="Access to attendance and marks is limited to these assignments."
        onClose={() => setAssignmentOpen(false)}
        dismissible={!assignmentSaving}
      >
        <form onSubmit={submitAssignment} noValidate>
          {assignmentError ? <Alert kind="error">{assignmentError}</Alert> : null}
          <div className="form-field">
            <label htmlFor="assignment-teacher">Teacher</label>
            <select
              id="assignment-teacher"
              value={assignmentForm.teacher_id}
              onChange={(event) =>
                setAssignmentForm((current) => ({ ...current, teacher_id: event.target.value }))
              }
            >
              <option value="">Choose a teacher</option>
              {teachers.map((teacher) => (
                <option key={teacher.id} value={teacher.id}>
                  {teacher.full_name} ({teacher.school_id})
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="assignment-class">Class</label>
            <select
              id="assignment-class"
              value={assignmentForm.class_id}
              onChange={(event) =>
                setAssignmentForm((current) => ({ ...current, class_id: event.target.value }))
              }
            >
              <option value="">Choose a class</option>
              {activeClasses.map((item) => (
                <option key={item.id} value={item.id}>
                  {classLabel(item)}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="assignment-subject">Subject</label>
            <select
              id="assignment-subject"
              value={assignmentForm.subject_id}
              onChange={(event) =>
                setAssignmentForm((current) => ({ ...current, subject_id: event.target.value }))
              }
            >
              <option value="">Choose a subject</option>
              {activeSubjects.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.code})
                </option>
              ))}
            </select>
          </div>
          <p className="field-hint">
            Teachers can only take attendance for an assigned class and enter marks for an assigned
            class and subject.
          </p>
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setAssignmentOpen(false)} disabled={assignmentSaving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={assignmentSaving}>
              {assignmentSaving ? <span className="spinner spinner-sm" aria-hidden="true" /> : null}
              {assignmentSaving ? "Saving…" : "Save assignment"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove teaching assignment?"
        message={
          removeTarget ? (
            <p>
              Remove <strong>{removeTarget.subjects?.name}</strong> for{" "}
              <strong>{removeTarget.staff?.full_name}</strong>? Historical attendance and marks are
              not deleted, but the teacher will lose future access to this class and subject.
            </p>
          ) : null
        }
        confirmLabel="Remove assignment"
        tone="danger"
        busy={removeBusy}
        onCancel={() => setRemoveTarget(null)}
        onConfirm={() => void confirmRemove()}
      />
    </>
  );
}

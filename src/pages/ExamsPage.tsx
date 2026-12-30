import { useMemo, useState, type FormEvent } from "react";
import { Alert } from "../components/Alert";
import { Badge } from "../components/Badge";
import { ConfirmDialog, Modal } from "../components/Modal";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, ErrorState, Loading } from "../components/States";
import { Icon } from "../components/Icon";
import {
  addExamSubject,
  createExam,
  deleteExamSubject,
  fetchClasses,
  fetchExams,
  fetchSubjects,
  setExamPublished,
  updateExam,
  updateExamSubjectMax,
} from "../lib/api";
import { classLabel, formatDate, todayIso } from "../lib/format";
import { useToast } from "../lib/toast";
import type { Exam, ExamSubject, SchoolClass, Subject } from "../lib/types";
import { useAsyncData } from "../lib/useAsyncData";

function validMaxMarks(value: string): boolean {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 1000 && parsed === Math.round(parsed * 100) / 100;
}

export function ExamsPage() {
  const toast = useToast();
  const records = useAsyncData(
    () => Promise.all([fetchExams(), fetchClasses(), fetchSubjects()]),
    [],
  );

  const [examOpen, setExamOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<Exam | null>(null);
  const [examForm, setExamForm] = useState({ class_id: "", name: "", exam_date: todayIso() });
  const [examError, setExamError] = useState<string | null>(null);
  const [examSaving, setExamSaving] = useState(false);

  const [subjectTarget, setSubjectTarget] = useState<Exam | null>(null);
  const [subjectForm, setSubjectForm] = useState({ subject_id: "", max_marks: "50" });
  const [subjectError, setSubjectError] = useState<string | null>(null);
  const [subjectSaving, setSubjectSaving] = useState(false);

  const [maxTarget, setMaxTarget] = useState<ExamSubject | null>(null);
  const [maxValue, setMaxValue] = useState("");
  const [maxError, setMaxError] = useState<string | null>(null);
  const [maxSaving, setMaxSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ExamSubject | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const [publishTarget, setPublishTarget] = useState<Exam | null>(null);
  const [publishBusy, setPublishBusy] = useState(false);

  const [exams, classes, subjects] = records.data ?? ([[], [], []] as [
    Exam[],
    SchoolClass[],
    Subject[],
  ]);
  const activeClasses = classes.filter((item) => item.is_active);
  const activeSubjects = subjects.filter((item) => item.is_active);

  function openAddExam() {
    setEditingExam(null);
    setExamForm({
      class_id: activeClasses[0]?.id ?? "",
      name: "",
      exam_date: todayIso(),
    });
    setExamError(null);
    setExamOpen(true);
  }

  function openEditExam(exam: Exam) {
    setEditingExam(exam);
    setExamForm({ class_id: exam.class_id, name: exam.name, exam_date: exam.exam_date });
    setExamError(null);
    setExamOpen(true);
  }

  async function submitExam(event: FormEvent) {
    event.preventDefault();
    setExamError(null);
    if (!examForm.class_id) {
      setExamError("Choose a class.");
      return;
    }
    if (!examForm.name.trim()) {
      setExamError("Enter an exam name.");
      return;
    }
    if (!examForm.exam_date) {
      setExamError("Choose the exam date.");
      return;
    }
    setExamSaving(true);
    try {
      if (editingExam) {
        await updateExam(editingExam.id, {
          name: examForm.name,
          exam_date: examForm.exam_date,
        });
        toast.success("Exam updated.");
      } else {
        await createExam(examForm);
        toast.success("Exam created. Add subjects and maximum marks next.");
      }
      setExamOpen(false);
      records.reload();
    } catch (error) {
      setExamError(error instanceof Error ? error.message : "Could not save the exam.");
    } finally {
      setExamSaving(false);
    }
  }

  function openAddSubject(exam: Exam) {
    const available = activeSubjects.filter(
      (subject) => !(exam.exam_subjects ?? []).some((item) => item.subject_id === subject.id),
    );
    setSubjectTarget(exam);
    setSubjectForm({ subject_id: available[0]?.id ?? "", max_marks: "50" });
    setSubjectError(null);
  }

  async function submitSubject(event: FormEvent) {
    event.preventDefault();
    if (!subjectTarget) return;
    setSubjectError(null);
    if (!subjectForm.subject_id) {
      setSubjectError("Choose a subject.");
      return;
    }
    if (!validMaxMarks(subjectForm.max_marks)) {
      setSubjectError("Maximum marks must be greater than 0 and no more than 1000.");
      return;
    }
    setSubjectSaving(true);
    try {
      await addExamSubject({
        exam_id: subjectTarget.id,
        subject_id: subjectForm.subject_id,
        max_marks: Number(subjectForm.max_marks),
      });
      toast.success("Subject and maximum marks added.");
      setSubjectTarget(null);
      records.reload();
    } catch (error) {
      setSubjectError(error instanceof Error ? error.message : "Could not add the subject.");
    } finally {
      setSubjectSaving(false);
    }
  }

  function openMax(subject: ExamSubject) {
    setMaxTarget(subject);
    setMaxValue(String(subject.max_marks));
    setMaxError(null);
  }

  async function submitMax(event: FormEvent) {
    event.preventDefault();
    if (!maxTarget) return;
    setMaxError(null);
    if (!validMaxMarks(maxValue)) {
      setMaxError("Maximum marks must be greater than 0 and no more than 1000.");
      return;
    }
    setMaxSaving(true);
    try {
      await updateExamSubjectMax(maxTarget.id, Number(maxValue));
      toast.success("Maximum marks updated.");
      setMaxTarget(null);
      records.reload();
    } catch (error) {
      setMaxError(error instanceof Error ? error.message : "Could not update maximum marks.");
    } finally {
      setMaxSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      await deleteExamSubject(deleteTarget.id);
      toast.success("Subject removed from the exam.");
      setDeleteTarget(null);
      records.reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not remove the subject.");
    } finally {
      setDeleteBusy(false);
    }
  }

  async function confirmPublish() {
    if (!publishTarget) return;
    setPublishBusy(true);
    try {
      await setExamPublished(publishTarget.id, !publishTarget.is_published);
      toast.success(
        publishTarget.is_published
          ? "Results unpublished. Students can no longer see this exam."
          : "Results published. Students can now see their own report cards.",
      );
      setPublishTarget(null);
      records.reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the result status.");
    } finally {
      setPublishBusy(false);
    }
  }

  const availableForTarget = useMemo(() => {
    if (!subjectTarget) return [];
    return activeSubjects.filter(
      (subject) =>
        !(subjectTarget.exam_subjects ?? []).some((item) => item.subject_id === subject.id),
    );
  }, [subjectTarget, activeSubjects]);

  if (records.loading && !records.data) return <Loading label="Loading exams…" />;
  if (records.error) return <ErrorState message={records.error} onRetry={records.reload} />;

  return (
    <>
      <PageHeader
        eyebrow="Examinations"
        title="Exams & maximum marks"
        description="Configure each exam and its subjects. Results become visible to students only after you publish them."
        actions={
          <button
            type="button"
            className="btn btn-primary"
            onClick={openAddExam}
            disabled={activeClasses.length === 0}
          >
            <Icon name="plus" size={17} />
            Create exam
          </button>
        }
      />

      {activeClasses.length === 0 ? (
        <Alert kind="warning" title="Create a class first">
          Exams belong to a class. Create the pilot class under Academics before configuring exams.
        </Alert>
      ) : null}

      {exams.length === 0 ? (
        <EmptyState
          icon="exam"
          title="No exams yet"
          description="Create an exam, add its subjects and maximum marks, then let teachers enter marks."
          action={
            activeClasses.length > 0 ? (
              <button type="button" className="btn btn-primary" onClick={openAddExam}>
                Create exam
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="exam-list">
          {exams.map((exam) => {
            const configuredSubjects = exam.exam_subjects ?? [];
            return (
              <section className="panel exam-card" key={exam.id}>
                <div className="exam-head">
                  <div>
                    <div className="exam-title-row">
                      <h2>{exam.name}</h2>
                      <Badge tone={exam.is_published ? "success" : "neutral"}>
                        {exam.is_published ? "Results published" : "Draft"}
                      </Badge>
                    </div>
                    <p className="muted">
                      {exam.classes
                        ? classLabel(exam.classes)
                        : classes.find((item) => item.id === exam.class_id)?.name ?? "Class"}{" "}
                      · Exam date {formatDate(exam.exam_date)}
                    </p>
                  </div>
                  <div className="exam-head-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => openEditExam(exam)}
                    >
                      <Icon name="edit" size={15} />
                      Edit
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${exam.is_published ? "btn-secondary" : "btn-primary"}`}
                      onClick={() => setPublishTarget(exam)}
                    >
                      {exam.is_published ? "Unpublish" : "Publish results"}
                    </button>
                  </div>
                </div>

                {exam.is_published ? (
                  <p className="exam-locked">
                    <Icon name="shield" size={16} />
                    Published. Unpublish to change subjects, maximum marks, or teacher mark entries.
                  </p>
                ) : null}

                <div className="table-wrap">
                  <table className="data-table compact-table">
                    <thead>
                      <tr>
                        <th>Subject</th>
                        <th>Maximum marks</th>
                        {exam.is_published ? null : <th className="align-right">Actions</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {configuredSubjects.length === 0 ? (
                        <tr>
                          <td colSpan={exam.is_published ? 2 : 3} className="table-empty">
                            No subjects configured yet. Add at least one before publishing.
                          </td>
                        </tr>
                      ) : (
                        configuredSubjects.map((subject) => (
                          <tr key={subject.id}>
                            <td data-label="Subject">
                              <strong>{subject.subjects?.name ?? "Subject"}</strong>
                              <span className="table-sub">{subject.subjects?.code}</span>
                            </td>
                            <td data-label="Maximum marks">{subject.max_marks}</td>
                            {exam.is_published ? null : (
                              <td data-label="Actions" className="align-right">
                                <div className="inline-actions">
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => openMax(subject)}
                                  >
                                    Edit max
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-ghost-danger btn-sm"
                                    onClick={() => setDeleteTarget(subject)}
                                  >
                                    Remove
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="exam-footer">
                  {exam.is_published ? (
                    <span className="muted">Unpublish to add or remove subjects.</span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => openAddSubject(exam)}
                      disabled={
                        activeSubjects.length === 0 ||
                        configuredSubjects.length >= activeSubjects.length
                      }
                    >
                      <Icon name="plus" size={15} />
                      Add subject
                    </button>
                  )}
                  <span className="muted">
                    {configuredSubjects.length} subject{configuredSubjects.length === 1 ? "" : "s"}{" "}
                    · total maximum{" "}
                    {configuredSubjects.reduce((sum, item) => sum + Number(item.max_marks), 0)}
                  </span>
                </div>
              </section>
            );
          })}
        </div>
      )}

      <Modal
        open={examOpen}
        title={editingExam ? "Edit exam" : "Create exam"}
        onClose={() => setExamOpen(false)}
        dismissible={!examSaving}
      >
        <form onSubmit={submitExam} noValidate>
          {examError ? <Alert kind="error">{examError}</Alert> : null}
          <div className="form-field">
            <label htmlFor="exam-class">Class</label>
            <select
              id="exam-class"
              value={examForm.class_id}
              onChange={(event) => setExamForm((current) => ({ ...current, class_id: event.target.value }))}
              disabled={Boolean(editingExam)}
            >
              <option value="">Choose a class</option>
              {classes.map((item) => (
                <option key={item.id} value={item.id}>
                  {classLabel(item)}
                </option>
              ))}
            </select>
            {editingExam ? <p className="field-hint">The class cannot be changed after creation.</p> : null}
          </div>
          <div className="form-field">
            <label htmlFor="exam-name">Exam name</label>
            <input
              id="exam-name"
              value={examForm.name}
              onChange={(event) => setExamForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="e.g. Unit Test 1"
              maxLength={100}
            />
          </div>
          <div className="form-field">
            <label htmlFor="exam-date">Exam date</label>
            <input
              id="exam-date"
              type="date"
              value={examForm.exam_date}
              onChange={(event) =>
                setExamForm((current) => ({ ...current, exam_date: event.target.value }))
              }
            />
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setExamOpen(false)} disabled={examSaving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={examSaving}>
              {examSaving ? <span className="spinner spinner-sm" aria-hidden="true" /> : null}
              {examSaving ? "Saving…" : editingExam ? "Save changes" : "Create exam"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(subjectTarget)}
        title="Add subject to exam"
        description={subjectTarget?.name}
        onClose={() => setSubjectTarget(null)}
        dismissible={!subjectSaving}
      >
        <form onSubmit={submitSubject} noValidate>
          {subjectError ? <Alert kind="error">{subjectError}</Alert> : null}
          {availableForTarget.length === 0 ? (
            <Alert kind="warning">
              Every active subject is already configured for this exam. Add another subject under
              Academics if needed.
            </Alert>
          ) : null}
          <div className="form-field">
            <label htmlFor="exam-subject">Subject</label>
            <select
              id="exam-subject"
              value={subjectForm.subject_id}
              onChange={(event) =>
                setSubjectForm((current) => ({ ...current, subject_id: event.target.value }))
              }
            >
              <option value="">Choose a subject</option>
              {availableForTarget.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name} ({subject.code})
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="exam-max">Maximum marks</label>
            <input
              id="exam-max"
              type="number"
              inputMode="decimal"
              min="0.01"
              max="1000"
              step="0.01"
              value={subjectForm.max_marks}
              onChange={(event) =>
                setSubjectForm((current) => ({ ...current, max_marks: event.target.value }))
              }
            />
            <p className="field-hint">
              Used to validate marks and calculate totals and percentages. No grading policy is
              applied.
            </p>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setSubjectTarget(null)} disabled={subjectSaving}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={subjectSaving || availableForTarget.length === 0}
            >
              {subjectSaving ? <span className="spinner spinner-sm" aria-hidden="true" /> : null}
              {subjectSaving ? "Saving…" : "Add subject"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(maxTarget)}
        title="Edit maximum marks"
        description={maxTarget?.subjects?.name}
        onClose={() => setMaxTarget(null)}
        dismissible={!maxSaving}
      >
        <form onSubmit={submitMax} noValidate>
          {maxError ? <Alert kind="error">{maxError}</Alert> : null}
          <div className="form-field">
            <label htmlFor="edit-max">Maximum marks</label>
            <input
              id="edit-max"
              type="number"
              inputMode="decimal"
              min="0.01"
              max="1000"
              step="0.01"
              value={maxValue}
              onChange={(event) => setMaxValue(event.target.value)}
            />
            <p className="field-hint">
              The database prevents reducing this below a mark already entered.
            </p>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setMaxTarget(null)} disabled={maxSaving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={maxSaving}>
              {maxSaving ? <span className="spinner spinner-sm" aria-hidden="true" /> : null}
              {maxSaving ? "Saving…" : "Save maximum"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove subject from exam?"
        message={
          deleteTarget ? (
            <p>
              Remove <strong>{deleteTarget.subjects?.name}</strong> from this exam? If any marks
              exist, the database will refuse and explain why.
            </p>
          ) : null
        }
        confirmLabel="Remove subject"
        tone="danger"
        busy={deleteBusy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />

      <ConfirmDialog
        open={Boolean(publishTarget)}
        title={publishTarget?.is_published ? "Unpublish results?" : "Publish results?"}
        message={
          publishTarget ? (
            publishTarget.is_published ? (
              <p>
                Students will no longer see this exam&apos;s report card. Marks are kept and teachers
                can edit marks again until it is republished.
              </p>
            ) : (
              <p>
                Students will see their own marks for <strong>{publishTarget.name}</strong>. Missing
                subject marks will be clearly marked as incomplete, not guessed. Make sure
                attendance and marks are final.
              </p>
            )
          ) : null
        }
        confirmLabel={publishTarget?.is_published ? "Unpublish" : "Publish results"}
        tone="primary"
        busy={publishBusy}
        onCancel={() => setPublishTarget(null)}
        onConfirm={() => void confirmPublish()}
      />
    </>
  );
}

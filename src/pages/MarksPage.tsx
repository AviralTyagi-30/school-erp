import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Alert } from "../components/Alert";
import { Badge } from "../components/Badge";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, ErrorState, Loading } from "../components/States";
import { Icon } from "../components/Icon";
import {
  fetchClassRoster,
  fetchExams,
  fetchMarks,
  saveMarks,
} from "../lib/api";
import { useAuth } from "../lib/auth";
import { classLabel, formatDate, formatNumber, isAdminRole } from "../lib/format";
import { useToast } from "../lib/toast";
import type { Exam, MarkRow, Student } from "../lib/types";
import { useAsyncData } from "../lib/useAsyncData";

type ValueMap = Record<string, string>;

function validMark(value: string, max: number): { valid: boolean; message: string } {
  const trimmed = value.trim();
  if (trimmed === "") return { valid: false, message: "Not entered" };
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return { valid: false, message: "Use a number with up to 2 decimals" };
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return { valid: false, message: "Enter a valid number" };
  if (parsed < 0) return { valid: false, message: "Cannot be negative" };
  if (parsed > max) return { valid: false, message: `Maximum is ${formatNumber(max)}` };
  return { valid: true, message: "Valid" };
}

function baselineFrom(marks: MarkRow[]): ValueMap {
  const map: ValueMap = {};
  for (const mark of marks) map[mark.student_id] = String(Number(mark.marks));
  return map;
}

export function MarksPage() {
  const { profile } = useAuth();
  const toast = useToast();
  const exams = useAsyncData(fetchExams, []);

  const [examId, setExamId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [values, setValues] = useState<ValueMap>({});
  const [baseline, setBaseline] = useState<ValueMap>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const examList = exams.data ?? [];
  const selectedExam: Exam | undefined = examList.find((exam) => exam.id === examId);
  const examSubjects = selectedExam?.exam_subjects ?? [];
  const selectedSubject = examSubjects.find((subject) => subject.subject_id === subjectId);
  const maxMarks = Number(selectedSubject?.max_marks ?? 0);

  useEffect(() => {
    if (examList.length === 0) return;
    if (examId && examList.some((exam) => exam.id === examId)) return;
    const preferred = examList.find((exam) => (exam.exam_subjects ?? []).length > 0) ?? examList[0];
    setExamId(preferred.id);
  }, [examList, examId]);

  useEffect(() => {
    if (!selectedExam) return;
    const subjects = selectedExam.exam_subjects ?? [];
    if (subjects.length === 0) {
      setSubjectId("");
      return;
    }
    if (subjectId && subjects.some((subject) => subject.subject_id === subjectId)) return;
    setSubjectId(subjects[0].subject_id);
  }, [selectedExam, subjectId]);

  const marksData = useAsyncData(async () => {
    if (!selectedExam || !subjectId) {
      return {
        examId: "",
        subjectId: "",
        roster: [] as Student[],
        marks: [] as MarkRow[],
      };
    }
    const [roster, marks] = await Promise.all([
      fetchClassRoster(selectedExam.class_id),
      fetchMarks(selectedExam.id, subjectId),
    ]);
    return { examId: selectedExam.id, subjectId, roster, marks };
  }, [selectedExam?.id, selectedExam?.class_id, subjectId]);

  const dataMatches =
    marksData.data?.examId === selectedExam?.id && marksData.data?.subjectId === subjectId;

  useEffect(() => {
    if (!marksData.data || !dataMatches) return;
    const next = baselineFrom(marksData.data.marks);
    setValues(next);
    setBaseline(next);
    setSaveError(null);
  }, [marksData.data, dataMatches]);

  const roster = marksData.data?.roster ?? [];
  const teacherLocked = profile?.role === "teacher" && Boolean(selectedExam?.is_published);
  const adminPublished = isAdminRole(profile?.role) && Boolean(selectedExam?.is_published);
  const canEdit = !teacherLocked && Boolean(selectedExam) && Boolean(selectedSubject);

  const rowValidations = useMemo(
    () =>
      roster.map((student) => {
        const value = values[student.id] ?? "";
        const result = validMark(value, maxMarks);
        const hadSaved = Boolean(baseline[student.id]);
        const clearedSaved = value.trim() === "" && hadSaved;
        return {
          studentId: student.id,
          ...result,
          clearedSaved,
        };
      }),
    [roster, values, maxMarks, baseline],
  );

  const invalidCount = rowValidations.filter(
    (row) => !row.valid && row.message !== "Not entered",
  ).length;
  const clearedCount = rowValidations.filter((row) => row.clearedSaved).length;
  const enteredCount = rowValidations.filter((row) => row.valid).length;
  const missingCount = rowValidations.filter((row) => row.message === "Not entered").length;

  const dirty = useMemo(
    () =>
      roster.some(
        (student) => (values[student.id] ?? "").trim() !== (baseline[student.id] ?? "").trim(),
      ),
    [roster, values, baseline],
  );

  const canSave =
    canEdit &&
    dirty &&
    invalidCount === 0 &&
    clearedCount === 0 &&
    enteredCount > 0 &&
    !saving;

  async function handleSave() {
    if (!selectedExam || !subjectId || !canSave) return;
    const entries = roster
      .map((student) => {
        const value = (values[student.id] ?? "").trim();
        if (value === "") return null;
        if (!validMark(value, maxMarks).valid) return null;
        return { student_id: student.id, marks: Number(value) };
      })
      .filter((entry): entry is { student_id: string; marks: number } => Boolean(entry));

    if (entries.length === 0) {
      setSaveError("Enter at least one mark before saving.");
      return;
    }

    setSaving(true);
    setSaveError(null);
    try {
      const result = await saveMarks({ examId: selectedExam.id, subjectId, entries });
      toast.success(
        `Marks saved: ${result.created} new, ${result.corrected} corrected, ${result.unchanged} unchanged.`,
      );
      marksData.reload();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not save marks.");
    } finally {
      setSaving(false);
    }
  }

  if (exams.loading && !exams.data) return <Loading label="Loading exams…" />;
  if (exams.error) return <ErrorState message={exams.error} onRetry={exams.reload} />;

  return (
    <>
      <PageHeader
        eyebrow="Marks entry"
        title="Exam marks"
        description="Enter marks only for the selected exam and subject. Blank entries remain incomplete — no score is guessed."
      />

      {examList.length === 0 ? (
        <EmptyState
          icon="exam"
          title="No exams available"
          description={
            isAdminRole(profile?.role)
              ? "Create an exam and add subject maximum marks before entering marks."
              : "The school office has not configured an exam for your assigned class yet."
          }
          action={
            isAdminRole(profile?.role) ? (
              <Link to="/exams" className="btn btn-primary">
                Open exams
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="toolbar marks-toolbar">
            <label className="compact-select compact-select-wide">
              <span>Exam</span>
              <select
                value={selectedExam?.id ?? ""}
                onChange={(event) => {
                  setExamId(event.target.value);
                  setSubjectId("");
                }}
              >
                {examList.map((exam) => (
                  <option key={exam.id} value={exam.id}>
                    {exam.name} ·{" "}
                    {exam.classes
                      ? `${exam.classes.name} ${exam.classes.section}`
                      : "Class"}
                    {exam.is_published ? " (published)" : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="compact-select compact-select-wide">
              <span>Subject</span>
              <select
                value={subjectId}
                onChange={(event) => setSubjectId(event.target.value)}
                disabled={examSubjects.length === 0}
              >
                {examSubjects.length === 0 ? <option value="">No subject configured</option> : null}
                {examSubjects.map((subject) => (
                  <option key={subject.subject_id} value={subject.subject_id}>
                    {subject.subjects?.name ?? "Subject"} (max {formatNumber(subject.max_marks)})
                  </option>
                ))}
              </select>
            </label>
            <div className="marks-context">
              {selectedExam ? (
                <>
                  <span>{formatDate(selectedExam.exam_date)}</span>
                  <span>
                    {selectedExam.classes ? classLabel(selectedExam.classes) : "Class"}
                  </span>
                </>
              ) : null}
            </div>
          </div>

          {selectedExam && examSubjects.length === 0 ? (
            <Alert kind="warning" title="This exam has no subjects">
              {isAdminRole(profile?.role)
                ? "Add subjects and maximum marks on the Exams page before entering marks."
                : "Ask the school office to configure subjects for this exam."}
            </Alert>
          ) : null}

          {teacherLocked ? (
            <Alert kind="warning" title="Results are published">
              Marks for this exam are locked for teachers. Ask the Principal or Admin to correct
              them. The values below are read-only.
            </Alert>
          ) : null}

          {adminPublished ? (
            <Alert kind="warning" title="This exam is published">
              As an administrator you can still correct marks. Changes are audited and will be
              reflected in the student report card immediately.
            </Alert>
          ) : null}

          {selectedExam && selectedSubject ? (
            !dataMatches ? (
              <Loading label="Loading marks roster…" />
            ) : marksData.error ? (
              <ErrorState message={marksData.error} onRetry={marksData.reload} />
            ) : roster.length === 0 ? (
              <EmptyState
                icon="students"
                title="No students in this class"
                description="Add active students before entering marks."
              />
            ) : (
              <div className="marks-card">
                <div className="roster-toolbar">
                  <div>
                    <strong>
                      {selectedSubject.subjects?.name ?? "Subject"} · {selectedExam.name}
                    </strong>
                    <p className="muted">
                      Maximum marks {formatNumber(maxMarks)} · {roster.length} students · no grades,
                      pass/fail or rank is calculated
                    </p>
                  </div>
                  <Badge tone="navy">{formatDate(selectedExam.exam_date)}</Badge>
                </div>

                <div className="marks-legend">
                  <span>
                    <span className="legend-dot legend-valid" /> Valid
                  </span>
                  <span>
                    <span className="legend-dot legend-missing" /> Not entered
                  </span>
                  <span>
                    <span className="legend-dot legend-invalid" /> Needs attention
                  </span>
                </div>

                <ol className="marks-roster">
                  {roster.map((student, index) => {
                    const value = values[student.id] ?? "";
                    const validation = rowValidations.find((row) => row.studentId === student.id);
                    const isInvalid =
                      validation && !validation.valid && validation.message !== "Not entered";
                    const isCleared = validation?.clearedSaved;
                    const wasSaved = Boolean(baseline[student.id]);
                    return (
                      <li className="marks-row" key={student.id}>
                        <span className="roster-index">{String(index + 1).padStart(2, "0")}</span>
                        <div className="roster-name">
                          <strong>{student.full_name}</strong>
                          <span>
                            {student.school_id}
                            {wasSaved ? " · Saved" : ""}
                          </span>
                        </div>
                        <div className="mark-input-wrap">
                          <input
                            type="text"
                            inputMode="decimal"
                            className={`mark-input${isInvalid || isCleared ? " invalid" : ""}${
                              validation?.valid ? " valid" : ""
                            }`}
                            value={value}
                            onChange={(event) => {
                              setValues((current) => ({
                                ...current,
                                [student.id]: event.target.value,
                              }));
                              setSaveError(null);
                            }}
                            placeholder="—"
                            aria-label={`Marks for ${student.full_name}`}
                            aria-invalid={Boolean(isInvalid || isCleared)}
                            disabled={!canEdit || saving}
                            maxLength={8}
                          />
                          <span className="mark-max">/ {formatNumber(maxMarks)}</span>
                        </div>
                        <span
                          className={`mark-status ${
                            isCleared || isInvalid
                              ? "mark-status-invalid"
                              : validation?.valid
                                ? "mark-status-valid"
                                : "mark-status-missing"
                          }`}
                        >
                          {isCleared
                            ? "Saved mark cannot be cleared here"
                            : validation?.message ?? "Not entered"}
                        </span>
                      </li>
                    );
                  })}
                </ol>

                {missingCount > 0 ? (
                  <Alert kind="info" title="Incomplete entry">
                    {missingCount} student{missingCount === 1 ? " has" : "s have"} no mark. You may save
                    the entered marks; the report card will show the exam as incomplete until every
                    subject has a mark.
                  </Alert>
                ) : null}

                {clearedCount > 0 ? (
                  <Alert kind="error" title="A saved mark was cleared">
                    Blanking a saved mark is not allowed here because it would be unclear whether the
                    mark should stay or be deleted. Enter a replacement value.
                  </Alert>
                ) : null}

                {invalidCount > 0 ? (
                  <Alert kind="error" title="Check the highlighted marks">
                    Every mark must be numeric, zero or above, and no higher than the configured
                    maximum of {formatNumber(maxMarks)}. Up to two decimal places are allowed.
                  </Alert>
                ) : null}

                {saveError ? <Alert kind="error">{saveError}</Alert> : null}

                <div className="save-bar">
                  <div className="save-status">
                    {invalidCount > 0 || clearedCount > 0 ? (
                      <>
                        <Icon name="alert" size={18} />
                        <span>Fix the highlighted marks before saving.</span>
                      </>
                    ) : !dirty ? (
                      <>
                        <Icon name="check" size={18} />
                        <span>No unsaved changes.</span>
                      </>
                    ) : (
                      <>
                        <Icon name="edit" size={18} />
                        <span>
                          Unsaved marks for {enteredCount} student
                          {enteredCount === 1 ? "" : "s"}. {missingCount} not entered.
                        </span>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-lg"
                    onClick={() => void handleSave()}
                    disabled={!canSave}
                  >
                    {saving ? <span className="spinner spinner-sm" aria-hidden="true" /> : null}
                    {saving ? "Saving marks…" : "Save marks"}
                  </button>
                </div>
              </div>
            )
          ) : null}
        </>
      )}
    </>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Alert } from "../components/Alert";
import { Badge } from "../components/Badge";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, ErrorState, Loading } from "../components/States";
import { Icon } from "../components/Icon";
import {
  fetchAttendance,
  fetchClassRoster,
  fetchClasses,
  fetchSchoolToday,
  saveAttendance,
} from "../lib/api";
import { useAuth } from "../lib/auth";
import { classLabel, formatDate, formatDateTime, isAdminRole, todayIso } from "../lib/format";
import { useToast } from "../lib/toast";
import type { AttendanceStatus, SchoolClass, Student } from "../lib/types";
import { useAsyncData } from "../lib/useAsyncData";

type EntryMap = Record<string, AttendanceStatus | undefined>;

function buildMap(roster: Student[], existing: { student_id: string; status: AttendanceStatus }[]): EntryMap {
  const map: EntryMap = {};
  const saved = new Map(existing.map((row) => [row.student_id, row.status]));
  for (const student of roster) {
    map[student.id] = saved.get(student.id);
  }
  return map;
}

export function AttendancePage() {
  const { profile } = useAuth();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const deviceToday = useRef(todayIso());
  const dateTouched = useRef(false);
  const schoolToday = useAsyncData(fetchSchoolToday, []);
  const today = schoolToday.data ?? deviceToday.current;
  const classes = useAsyncData(fetchClasses, []);
  const activeClasses = useMemo(
    () => (classes.data ?? []).filter((item) => item.is_active),
    [classes.data],
  );

  const requestedClass = searchParams.get("class");
  const [classId, setClassId] = useState("");
  const [date, setDate] = useState(deviceToday.current);
  const [entries, setEntries] = useState<EntryMap>({});
  const [baseline, setBaseline] = useState<EntryMap>({});
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (activeClasses.length === 0) return;
    if (classId && activeClasses.some((item) => item.id === classId)) return;
    const preferred = requestedClass && activeClasses.some((item) => item.id === requestedClass)
      ? requestedClass
      : activeClasses[0].id;
    setClassId(preferred);
  }, [activeClasses, classId, requestedClass]);

  // The database owns "today" (school timezone). Adopt it unless the user has
  // already picked a date, so the default is correct on any device clock.
  useEffect(() => {
    if (!schoolToday.data || dateTouched.current) return;
    setDate((current) => (current === deviceToday.current ? schoolToday.data! : current));
  }, [schoolToday.data]);

  const attendance = useAsyncData(async () => {
    if (!classId) return { classId: "", date, roster: [] as Student[], existing: [] };
    const [roster, existing] = await Promise.all([
      fetchClassRoster(classId),
      fetchAttendance(classId, date),
    ]);
    return { classId, date, roster, existing };
  }, [classId, date]);

  const dataMatches = attendance.data?.classId === classId && attendance.data?.date === date;

  useEffect(() => {
    if (!attendance.data || !dataMatches) return;
    const next = buildMap(
      attendance.data.roster,
      attendance.data.existing.map((row) => ({
        student_id: row.student_id,
        status: row.status,
      })),
    );
    setEntries(next);
    setBaseline(next);
    setReason("");
    setSaveError(null);
  }, [attendance.data, dataMatches]);

  const roster = attendance.data?.roster ?? [];
  const existing = attendance.data?.existing ?? [];
  const isPast = date < today;
  const isFuture = date > today;
  const roleLocked = profile?.role === "teacher" && date !== today;
  const canEdit = !roleLocked && !isFuture;

  const counts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let unmarked = 0;
    for (const student of roster) {
      const status = entries[student.id];
      if (status === "present") present += 1;
      else if (status === "absent") absent += 1;
      else unmarked += 1;
    }
    return { present, absent, unmarked };
  }, [roster, entries]);

  const dirty = useMemo(
    () => roster.some((student) => entries[student.id] !== baseline[student.id]),
    [roster, entries, baseline],
  );

  const savedCount = existing.length;
  const latestChange = existing.reduce<string | null>((latest, row) => {
    if (!latest) return row.updated_at;
    return row.updated_at > latest ? row.updated_at : latest;
  }, null);

  const reasonMissing = isAdminRole(profile?.role) && isPast && dirty && reason.trim().length === 0;
  const canSave =
    canEdit &&
    roster.length > 0 &&
    counts.unmarked === 0 &&
    dirty &&
    !reasonMissing &&
    !saving;

  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function setStatus(studentId: string, status: AttendanceStatus) {
    if (!canEdit) return;
    setEntries((current) => ({ ...current, [studentId]: status }));
    setSaveError(null);
  }

  function markAll(status: AttendanceStatus) {
    if (!canEdit) return;
    const next: EntryMap = {};
    for (const student of roster) next[student.id] = status;
    setEntries(next);
    setSaveError(null);
  }

  async function handleSave() {
    if (!classId || !canSave) return;
    const payload = roster
      .map((student) => ({ student_id: student.id, status: entries[student.id] }))
      .filter((entry): entry is { student_id: string; status: AttendanceStatus } =>
        Boolean(entry.status),
      );

    if (payload.length !== roster.length) {
      setSaveError("Mark every student as Present or Absent before saving.");
      return;
    }

    setSaving(true);
    setSaveError(null);
    try {
      const result = await saveAttendance({
        classId,
        date,
        entries: payload,
        reason: isPast ? reason : null,
      });
      toast.success(
        `Attendance saved for ${result.total} student${result.total === 1 ? "" : "s"}${
          result.corrected > 0 ? `, ${result.corrected} corrected` : ""
        }.`,
      );
      attendance.reload();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not save attendance.");
    } finally {
      setSaving(false);
    }
  }

  if (classes.loading && !classes.data) return <Loading label="Loading classes…" />;
  if (classes.error) return <ErrorState message={classes.error} onRetry={classes.reload} />;

  const selectedClass: SchoolClass | undefined = activeClasses.find((item) => item.id === classId);

  return (
    <>
      <PageHeader
        eyebrow="Daily attendance"
        title="Attendance"
        description="Mark every student explicitly. Nothing is guessed or pre-filled. Teachers can correct today's record until the day ends."
      />

      {activeClasses.length === 0 ? (
        <EmptyState
          icon="attendance"
          title="No class available"
          description="The school office must create the pilot class and assign you before attendance can be taken."
        />
      ) : (
        <>
          <div className="toolbar attendance-toolbar">
            <label className="compact-select compact-select-wide">
              <span>Class</span>
              <select value={classId} onChange={(event) => setClassId(event.target.value)}>
                {activeClasses.map((item) => (
                  <option key={item.id} value={item.id}>
                    {classLabel(item)}
                  </option>
                ))}
              </select>
            </label>
            <label className="compact-select">
              <span>Date</span>
              <input
                type="date"
                value={date}
                max={today}
                onChange={(event) => {
                  dateTouched.current = true;
                  setDate(event.target.value);
                }}
              />
            </label>
            <div className="attendance-summary">
              <Badge tone="success">{counts.present} present</Badge>
              <Badge tone="danger">{counts.absent} absent</Badge>
              {counts.unmarked > 0 ? <Badge tone="warning">{counts.unmarked} not marked</Badge> : null}
            </div>
          </div>

          {isFuture ? (
            <Alert kind="error" title="Future date">
              Attendance cannot be recorded for a future date. Choose today or an earlier date.
            </Alert>
          ) : null}

          {roleLocked ? (
            <Alert kind="warning" title="This day is locked for teachers">
              Teachers can only save attendance on the current day. Only the Principal or Admin can
              add or correct attendance for {formatDate(date)}, and a correction reason is required.
            </Alert>
          ) : null}

          {isAdminRole(profile?.role) && isPast ? (
            <Alert kind="info" title="Correcting a previous day">
              A correction reason is required and will be stored in the audit trail. The reason is
              saved with every row changed in this batch.
            </Alert>
          ) : null}

          {existing.length > 0 ? (
            <div className={`saved-banner${roleLocked ? " saved-banner-locked" : ""}`}>
              <span className="saved-check">
                <Icon name={roleLocked ? "shield" : "check"} size={17} />
              </span>
              <div>
                <strong>
                  Attendance {roleLocked ? "saved and locked" : "already saved"} for{" "}
                  {formatDate(date)}
                </strong>
                <p>
                  {savedCount} of {roster.length} students recorded. Last change{" "}
                  {formatDateTime(latestChange)}
                  {existing[0]?.correction_reason
                    ? ` · Reason: ${existing[0].correction_reason}`
                    : ""}
                </p>
              </div>
            </div>
          ) : !isFuture ? (
            <Alert kind="warning" title="Not saved yet">
              No attendance has been saved for this class on {formatDate(date)}. Mark every student
              before using Save Attendance.
            </Alert>
          ) : null}

          {attendance.loading && !dataMatches ? (
            <Loading label="Loading class roster…" />
          ) : attendance.error ? (
            <ErrorState message={attendance.error} onRetry={attendance.reload} />
          ) : roster.length === 0 ? (
            <EmptyState
              icon="students"
              title="No active students"
              description="This class has no active students. Add students or ask the school office to check the roster."
            />
          ) : (
            <div className="attendance-card">
              <div className="roster-toolbar">
                <div>
                  <strong>
                    {selectedClass ? classLabel(selectedClass) : "Class"} roster
                  </strong>
                  <p className="muted">{roster.length} active students</p>
                </div>
                <div className="inline-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => markAll("present")}
                    disabled={!canEdit}
                  >
                    Mark all present
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => markAll("absent")}
                    disabled={!canEdit}
                  >
                    Mark all absent
                  </button>
                </div>
              </div>

              <ol className="attendance-roster">
                {roster.map((student, index) => {
                  const status = entries[student.id];
                  return (
                    <li className={`attendance-row status-${status ?? "unmarked"}`} key={student.id}>
                      <span className="roster-index">{String(index + 1).padStart(2, "0")}</span>
                      <div className="roster-name">
                        <strong>{student.full_name}</strong>
                        <span>{student.school_id}</span>
                      </div>
                      <div className="status-control" role="group" aria-label={`Attendance for ${student.full_name}`}>
                        <button
                          type="button"
                          className={`status-button present${status === "present" ? " active" : ""}`}
                          aria-pressed={status === "present"}
                          onClick={() => setStatus(student.id, "present")}
                          disabled={!canEdit}
                        >
                          Present
                        </button>
                        <button
                          type="button"
                          className={`status-button absent${status === "absent" ? " active" : ""}`}
                          aria-pressed={status === "absent"}
                          onClick={() => setStatus(student.id, "absent")}
                          disabled={!canEdit}
                        >
                          Absent
                        </button>
                      </div>
                      {!status ? <span className="unmarked-label">Not marked</span> : null}
                    </li>
                  );
                })}
              </ol>

              {isAdminRole(profile?.role) && isPast ? (
                <div className="form-field save-reason">
                  <label htmlFor="correction-reason">Correction reason</label>
                  <textarea
                    id="correction-reason"
                    rows={2}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Explain why this previous-day attendance is being added or changed."
                    disabled={saving}
                  />
                  {reasonMissing ? (
                    <p className="field-error">Enter a reason before saving a previous-day change.</p>
                  ) : null}
                </div>
              ) : null}

              {saveError ? <Alert kind="error">{saveError}</Alert> : null}

              <div className="save-bar">
                <div className="save-status">
                  {counts.unmarked > 0 ? (
                    <>
                      <Icon name="alert" size={18} />
                      <span>
                        {counts.unmarked} student{counts.unmarked === 1 ? "" : "s"} not marked.
                        Attendance cannot be saved yet.
                      </span>
                    </>
                  ) : !dirty ? (
                    <>
                      <Icon name="check" size={18} />
                      <span>
                        {existing.length > 0
                          ? "No unsaved changes."
                          : "All students marked. Save to record attendance."}
                      </span>
                    </>
                  ) : (
                    <>
                      <Icon name="edit" size={18} />
                      <span>Unsaved attendance changes.</span>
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
                  {saving ? "Saving attendance…" : "Save attendance"}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}

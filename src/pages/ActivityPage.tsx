import { useState } from "react";
import { Badge } from "../components/Badge";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, ErrorState, Loading } from "../components/States";
import { Icon } from "../components/Icon";
import { fetchAttendanceAudit, fetchMarksAudit } from "../lib/api";
import { formatDateTime, formatNumber } from "../lib/format";
import { useAsyncData } from "../lib/useAsyncData";

type Tab = "attendance" | "marks";

export function ActivityPage() {
  const [tab, setTab] = useState<Tab>("attendance");
  const audit = useAsyncData(() => Promise.all([fetchAttendanceAudit(100), fetchMarksAudit(100)]), []);
  const [attendance, marks] = audit.data ?? [[], []] as [
    Awaited<ReturnType<typeof fetchAttendanceAudit>>,
    Awaited<ReturnType<typeof fetchMarksAudit>>,
  ];

  if (audit.loading && !audit.data) return <Loading label="Loading activity log…" />;
  if (audit.error) return <ErrorState message={audit.error} onRetry={audit.reload} />;

  return (
    <>
      <PageHeader
        eyebrow="Audit trail"
        title="Activity"
        description="Append-only record of attendance and marks changes. Each entry stores the actor, timestamp and any required correction reason."
      />

      <div className="tabs" role="tablist" aria-label="Activity type">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "attendance"}
          className={tab === "attendance" ? "tab active" : "tab"}
          onClick={() => setTab("attendance")}
        >
          Attendance <span className="tab-count">{attendance.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "marks"}
          className={tab === "marks" ? "tab active" : "tab"}
          onClick={() => setTab("marks")}
        >
          Marks <span className="tab-count">{marks.length}</span>
        </button>
      </div>

      <div className="audit-note">
        <Icon name="shield" size={18} />
        <span>
          Records cannot be edited or deleted from the browser. The latest 100 entries of each type
          are shown.
        </span>
      </div>

      {tab === "attendance" ? (
        attendance.length === 0 ? (
          <EmptyState
            icon="activity"
            title="No attendance activity yet"
            description="Attendance creations and corrections will appear here with the actor and reason."
          />
        ) : (
          <div className="panel table-panel">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Student</th>
                    <th>Class</th>
                    <th>Change</th>
                    <th>Actor</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {attendance.map((row) => (
                    <tr key={row.id}>
                      <td data-label="When">{formatDateTime(row.changed_at)}</td>
                      <td data-label="Student">
                        <strong>{row.student_name}</strong>
                      </td>
                      <td data-label="Class">{row.class_label}</td>
                      <td data-label="Change">
                        <div className="audit-change">
                          <Badge tone={row.action === "created" ? "navy" : "warning"}>
                            {row.action === "created" ? "Created" : "Corrected"}
                          </Badge>
                          <span>
                            {row.old_status ? `${row.old_status} → ` : ""}
                            <strong>{row.new_status}</strong>
                          </span>
                        </div>
                      </td>
                      <td data-label="Actor">{row.actor_name}</td>
                      <td data-label="Reason">{row.reason ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : marks.length === 0 ? (
        <EmptyState
          icon="activity"
          title="No marks activity yet"
          description="Every mark created or corrected by a teacher or administrator will appear here."
        />
      ) : (
        <div className="panel table-panel">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Student</th>
                  <th>Exam / subject</th>
                  <th>Change</th>
                  <th>Actor</th>
                </tr>
              </thead>
              <tbody>
                {marks.map((row) => (
                  <tr key={row.id}>
                    <td data-label="When">{formatDateTime(row.changed_at)}</td>
                    <td data-label="Student">
                      <strong>{row.student_name}</strong>
                    </td>
                    <td data-label="Exam / subject">
                      {row.exam_name}
                      <span className="table-sub">{row.subject_name}</span>
                    </td>
                    <td data-label="Change">
                      <div className="audit-change">
                        <Badge tone={row.action === "created" ? "navy" : "warning"}>
                          {row.action === "created" ? "Created" : "Corrected"}
                        </Badge>
                        <span>
                          {row.old_marks === null
                            ? formatNumber(row.new_marks)
                            : `${formatNumber(row.old_marks)} → ${formatNumber(row.new_marks)}`}
                        </span>
                      </div>
                    </td>
                    <td data-label="Actor">{row.actor_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}

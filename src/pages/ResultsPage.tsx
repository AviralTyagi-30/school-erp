import { Alert } from "../components/Alert";
import { Badge } from "../components/Badge";
import { PageHeader } from "../components/PageHeader";
import { EmptyState, ErrorState, Loading } from "../components/States";
import { Icon } from "../components/Icon";
import { getMyResults } from "../lib/api";
import { useAuth } from "../lib/auth";
import { formatDate, formatNumber, formatPercent } from "../lib/format";
import { useAsyncData } from "../lib/useAsyncData";

export function ResultsPage() {
  const { profile } = useAuth();
  const results = useAsyncData(getMyResults, []);

  if (results.loading && !results.data) return <Loading label="Loading your report cards…" />;
  if (results.error) return <ErrorState message={results.error} onRetry={results.reload} />;

  const reports = results.data ?? [];

  return (
    <>
      <PageHeader
        eyebrow="My results"
        title="Report cards"
        description="Only your own published exam results are shown. Totals and percentages use the maximum marks configured by the school."
      />

      <div className="student-identity">
        <span className="avatar">{profile?.full_name?.slice(0, 2).toUpperCase()}</span>
        <div>
          <strong>{profile?.full_name}</strong>
          <span>School ID {profile?.school_id}</span>
        </div>
      </div>

      {reports.length === 0 ? (
        <EmptyState
          icon="results"
          title="No published results yet"
          description="When the school office publishes an exam, your subject marks, total and percentage will appear here."
        />
      ) : (
        <div className="result-list">
          {reports.map((report) => {
            const incomplete = !report.is_complete;
            return (
              <article className="panel result-card" key={report.exam_id}>
                <div className="result-head">
                  <div>
                    <p className="eyebrow">Published {formatDate(report.published_at)}</p>
                    <h2>{report.exam_name}</h2>
                    <p className="muted">Exam date {formatDate(report.exam_date)}</p>
                  </div>
                  <Badge tone={incomplete ? "warning" : "success"}>
                    {incomplete ? "Incomplete" : "All subjects entered"}
                  </Badge>
                </div>

                {incomplete ? (
                  <Alert kind="warning" title="This result is not final">
                    {report.missing_count} of {report.subject_count} subject
                    {report.subject_count === 1 ? "" : "s"} have no mark. The total and percentage
                    below use only subjects with entered marks and must not be treated as final.
                  </Alert>
                ) : null}

                <div className="result-summary">
                  <div>
                    <span>Total obtained</span>
                    <strong>{formatNumber(report.total_obtained)}</strong>
                  </div>
                  <div>
                    <span>Maximum (entered subjects)</span>
                    <strong>{formatNumber(report.total_max_entered)}</strong>
                  </div>
                  <div>
                    <span>Configured maximum</span>
                    <strong>{formatNumber(report.total_max_configured)}</strong>
                  </div>
                  <div>
                    <span>{incomplete ? "Provisional percentage" : "Percentage"}</span>
                    <strong>{formatPercent(report.percentage)}</strong>
                  </div>
                </div>

                <div className="table-wrap">
                  <table className="data-table result-table">
                    <thead>
                      <tr>
                        <th>Subject</th>
                        <th>Code</th>
                        <th className="align-right">Maximum</th>
                        <th className="align-right">Marks</th>
                        <th className="align-right">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.subjects.map((subject) => (
                        <tr key={subject.subject_id}>
                          <td data-label="Subject">
                            <strong>{subject.subject_name}</strong>
                          </td>
                          <td data-label="Code">{subject.subject_code}</td>
                          <td data-label="Maximum" className="align-right">
                            {formatNumber(subject.max_marks)}
                          </td>
                          <td data-label="Marks" className="align-right">
                            {subject.marks_obtained === null ? "—" : formatNumber(subject.marks_obtained)}
                          </td>
                          <td data-label="Status" className="align-right">
                            {subject.status === "entered" ? (
                              <Badge tone="success">Entered</Badge>
                            ) : (
                              <Badge tone="warning">Not entered</Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <p className="result-footnote">
                  <Icon name="shield" size={15} />
                  No grades, pass/fail result or rank is calculated because the school has not
                  configured that policy in this release.
                </p>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

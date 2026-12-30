import { Link } from "react-router-dom";
import { Alert } from "../components/Alert";
import { Badge } from "../components/Badge";
import { Icon, type IconName } from "../components/Icon";
import { PageHeader } from "../components/PageHeader";
import { StatCard } from "../components/StatCard";
import { EmptyState, ErrorState, Loading } from "../components/States";
import { fetchAdminOverview, fetchClasses, fetchTeacherOverview, getMyResults } from "../lib/api";
import { useAuth } from "../lib/auth";
import { classLabel, formatDate, formatPercent, isAdminRole } from "../lib/format";
import { useAsyncData } from "../lib/useAsyncData";

function QuickAction({
  to,
  icon,
  title,
  description,
}: {
  to: string;
  icon: IconName;
  title: string;
  description: string;
}) {
  return (
    <Link to={to} className="quick-action">
      <span className="quick-action-icon">
        <Icon name={icon} size={20} />
      </span>
      <span>
        <strong>{title}</strong>
        <small>{description}</small>
      </span>
      <Icon name="arrowRight" size={17} className="quick-action-arrow" />
    </Link>
  );
}

function AdminDashboard() {
  const overview = useAsyncData(fetchAdminOverview, []);
  const classes = useAsyncData(fetchClasses, []);

  if (overview.loading && !overview.data) return <Loading label="Loading school overview…" />;
  if (overview.error) return <ErrorState message={overview.error} onRetry={overview.reload} />;

  const data = overview.data;
  if (!data) return null;
  const activeClasses = classes.data?.filter((item) => item.is_active) ?? [];

  return (
    <>
      <PageHeader
        eyebrow="School office"
        title="Dashboard"
        description="A quick view of the pilot class and the work that needs attention today."
        actions={
          <Link to="/students" className="btn btn-primary">
            <Icon name="students" size={17} />
            Manage students
          </Link>
        }
      />

      {data.activeClasses === 0 ? (
        <Alert kind="warning" title="Set up the pilot class first">
          No active class exists yet. Create the class, add subjects and assign teachers before
          taking attendance or entering marks.{" "}
          <Link to="/academics" className="text-link">
            Open academics
          </Link>
        </Alert>
      ) : null}

      <div className="stats-grid">
        <StatCard
          icon="students"
          label="Active students"
          value={data.activeStudents}
          hint="Pilot class records"
          to="/students"
        />
        <StatCard
          icon="teacher"
          label="Teachers"
          value={data.activeTeachers}
          hint="Active teacher records"
          to="/teachers"
        />
        <StatCard
          icon="academics"
          label="Active classes"
          value={data.activeClasses}
          hint={activeClasses[0] ? classLabel(activeClasses[0]) : "No class yet"}
          to="/academics"
          tone="green"
        />
        <StatCard
          icon="attendance"
          label="Attendance entries today"
          value={data.attendanceToday}
          hint="Saved for today"
          to="/attendance"
          tone="maroon"
        />
      </div>

      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Quick actions</p>
              <h2>Common school-office tasks</h2>
            </div>
          </div>
          <div className="quick-actions">
            <QuickAction
              to="/students"
              icon="students"
              title="Student records"
              description="Add, edit or deactivate pilot-class students"
            />
            <QuickAction
              to="/teachers"
              icon="teacher"
              title="Teacher records and logins"
              description="Manage staff records and account provisioning"
            />
            <QuickAction
              to="/academics"
              icon="academics"
              title="Classes, subjects and assignments"
              description="Set up the pilot class and teaching assignments"
            />
            <QuickAction
              to="/exams"
              icon="exam"
              title="Exams and maximum marks"
              description="Configure exams, subjects and publish results"
            />
            <QuickAction
              to="/attendance"
              icon="attendance"
              title="Attendance"
              description="Review or correct daily class attendance"
            />
            <QuickAction
              to="/marks"
              icon="marks"
              title="Marks"
              description="Review or correct subject marks"
            />
          </div>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Pilot class</p>
              <h2>Class status</h2>
            </div>
            <Link to="/academics" className="text-link">
              Manage
            </Link>
          </div>
          {classes.loading ? (
            <Loading label="Loading classes…" />
          ) : activeClasses.length === 0 ? (
            <EmptyState
              icon="academics"
              title="No active class"
              description="Create the pilot class to start adding students and recording attendance."
              action={
                <Link to="/academics" className="btn btn-primary">
                  Create class
                </Link>
              }
            />
          ) : (
            <div className="class-status-list">
              {activeClasses.map((item) => (
                <div className="class-status-row" key={item.id}>
                  <span className="class-status-icon">
                    <Icon name="academics" size={18} />
                  </span>
                  <div>
                    <strong>{item.name}</strong>
                    <small>
                      Section {item.section} · {item.academic_year}
                    </small>
                  </div>
                  <Badge tone="success">Active</Badge>
                </div>
              ))}
            </div>
          )}
          <div className="info-strip">
            <Icon name="shield" size={18} />
            <p>
              Attendance and marks changes are recorded with the actor and timestamp in the{" "}
              <Link to="/activity" className="text-link">
                activity log
              </Link>
              .
            </p>
          </div>
        </section>
      </div>
    </>
  );
}

function TeacherDashboard() {
  const summary = useAsyncData(fetchTeacherOverview, []);
  const { profile } = useAuth();

  if (summary.loading && !summary.data) return <Loading label="Loading your classes…" />;
  if (summary.error) return <ErrorState message={summary.error} onRetry={summary.reload} />;

  const classes = summary.data ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Teacher workspace"
        title="Dashboard"
        description={`Welcome, ${profile?.full_name ?? "teacher"}. Here are the classes and subjects assigned to you.`}
        actions={
          <Link to="/attendance" className="btn btn-primary">
            <Icon name="attendance" size={17} />
            Take attendance
          </Link>
        }
      />

      {classes.length === 0 ? (
        <EmptyState
          icon="academics"
          title="No class assignments yet"
          description="The school office needs to assign you to a class and subject before attendance or marks entry becomes available."
        />
      ) : (
        <div className="teacher-class-grid">
          {classes.map((item) => {
            const complete = item.rosterCount > 0 && item.markedToday === item.rosterCount;
            const partial = item.markedToday > 0 && !complete;
            return (
              <section className="panel teacher-class-card" key={item.classInfo.id}>
                <div className="panel-heading">
                  <div>
                    <p className="eyebrow">Assigned class</p>
                    <h2>{item.classInfo.name}</h2>
                    <p className="muted">
                      Section {item.classInfo.section} · {item.classInfo.academic_year}
                    </p>
                  </div>
                  <Badge tone={complete ? "success" : partial ? "warning" : "danger"}>
                    {complete ? "Attendance saved" : partial ? "Partly saved" : "Not saved today"}
                  </Badge>
                </div>

                <div className="mini-stats">
                  <div>
                    <span>Students</span>
                    <strong>{item.rosterCount}</strong>
                  </div>
                  <div>
                    <span>Marked today</span>
                    <strong>
                      {item.markedToday}/{item.rosterCount}
                    </strong>
                  </div>
                </div>

                <div className="subject-chips">
                  {item.subjects.map((subject) => (
                    <span className="subject-chip" key={subject}>
                      {subject}
                    </span>
                  ))}
                </div>

                <div className="card-actions">
                  <Link
                    to={`/attendance?class=${item.classInfo.id}`}
                    className="btn btn-primary btn-sm"
                  >
                    Attendance
                  </Link>
                  <Link to="/marks" className="btn btn-secondary btn-sm">
                    Enter marks
                  </Link>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}

function StudentDashboard() {
  const { profile } = useAuth();
  const results = useAsyncData(getMyResults, []);
  const classes = useAsyncData(fetchClasses, []);

  if (results.loading && !results.data) return <Loading label="Loading your report cards…" />;
  if (results.error) return <ErrorState message={results.error} onRetry={results.reload} />;

  const reports = results.data ?? [];
  const latest = reports[0];
  const classInfo = classes.data?.find((item) => item.id === profile?.class_id);

  return (
    <>
      <PageHeader
        eyebrow="Student workspace"
        title={`Hello, ${profile?.full_name?.split(" ")[0] ?? "student"}`}
        description="Your profile and the exam results that the school has published."
        actions={
          <Link to="/results" className="btn btn-primary">
            <Icon name="results" size={17} />
            View report cards
          </Link>
        }
      />

      <div className="student-summary-grid">
        <section className="panel profile-summary">
          <span className="avatar avatar-large">
            {profile?.full_name
              ?.split(/\s+/)
              .slice(0, 2)
              .map((part) => part[0])
              .join("")}
          </span>
          <div>
            <p className="eyebrow">Student profile</p>
            <h2>{profile?.full_name}</h2>
            <p className="muted">School ID: {profile?.school_id}</p>
            <p className="muted">{classInfo ? classLabel(classInfo) : "Class not assigned"}</p>
          </div>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Latest published exam</p>
              <h2>{latest ? latest.exam_name : "No results yet"}</h2>
            </div>
          </div>
          {latest ? (
            <>
              <div className="result-highlight">
                <div>
                  <span>Total</span>
                  <strong>
                    {latest.total_obtained} / {latest.total_max_configured}
                  </strong>
                </div>
                <div>
                  <span>{latest.is_complete ? "Percentage" : "Provisional %"}</span>
                  <strong>{formatPercent(latest.percentage)}</strong>
                </div>
              </div>
              <p className="muted">
                Exam date: {formatDate(latest.exam_date)} ·{" "}
                {latest.is_complete
                  ? "All subjects entered"
                  : `${latest.missing_count} subject${latest.missing_count === 1 ? "" : "s"} not entered`}
              </p>
              <Link to="/results" className="text-link">
                Open full report card <Icon name="arrowRight" size={15} />
              </Link>
            </>
          ) : (
            <EmptyState
              icon="results"
              title="Results not published"
              description="Exam results will appear here after the school office publishes them."
            />
          )}
        </section>
      </div>

      <Alert kind="info" title="Only your own records">
        This workspace shows only your own profile and published results. Contact the school office
        if any detail is incorrect.
      </Alert>
    </>
  );
}

export function DashboardPage() {
  const { profile } = useAuth();
  if (!profile) return null;
  if (isAdminRole(profile.role)) return <AdminDashboard />;
  if (profile.role === "teacher") return <TeacherDashboard />;
  return <StudentDashboard />;
}

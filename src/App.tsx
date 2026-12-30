import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { RequireAuth, RoleGate } from "./components/Guards";
import { SetupRequired } from "./components/SetupRequired";
import { isConfigured } from "./lib/config";
import { AuthProvider } from "./lib/auth";
import { SchoolProvider } from "./lib/school";
import { ToastProvider } from "./lib/toast";
import type { UserRole } from "./lib/types";
import { AccountPage } from "./pages/AccountPage";
import { AcademicsPage } from "./pages/AcademicsPage";
import { ActivityPage } from "./pages/ActivityPage";
import { AttendancePage } from "./pages/AttendancePage";
import { DashboardPage } from "./pages/DashboardPage";
import { ExamsPage } from "./pages/ExamsPage";
import { LoginPage } from "./pages/LoginPage";
import { MarksPage } from "./pages/MarksPage";
import { ResultsPage } from "./pages/ResultsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { StudentsPage } from "./pages/StudentsPage";
import { TeachersPage } from "./pages/TeachersPage";

const ADMIN_ROLES: UserRole[] = ["principal", "admin"];
const TEACHING_ROLES: UserRole[] = ["teacher", "principal", "admin"];

function NotFoundPage() {
  return (
    <div className="empty-state">
      <h1>Page not found</h1>
      <p>The page you opened is not part of this school workspace.</p>
      <Link to="/" className="btn btn-primary">
        Back to dashboard
      </Link>
    </div>
  );
}

export default function App() {
  if (!isConfigured) return <SetupRequired />;

  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <SchoolProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route element={<RequireAuth />}>
                <Route element={<AppShell />}>
                  <Route index element={<DashboardPage />} />
                  <Route
                    path="students"
                    element={
                      <RoleGate allow={ADMIN_ROLES}>
                        <StudentsPage />
                      </RoleGate>
                    }
                  />
                  <Route
                    path="teachers"
                    element={
                      <RoleGate allow={ADMIN_ROLES}>
                        <TeachersPage />
                      </RoleGate>
                    }
                  />
                  <Route
                    path="academics"
                    element={
                      <RoleGate allow={ADMIN_ROLES}>
                        <AcademicsPage />
                      </RoleGate>
                    }
                  />
                  <Route
                    path="exams"
                    element={
                      <RoleGate allow={ADMIN_ROLES}>
                        <ExamsPage />
                      </RoleGate>
                    }
                  />
                  <Route
                    path="attendance"
                    element={
                      <RoleGate allow={TEACHING_ROLES}>
                        <AttendancePage />
                      </RoleGate>
                    }
                  />
                  <Route
                    path="marks"
                    element={
                      <RoleGate allow={TEACHING_ROLES}>
                        <MarksPage />
                      </RoleGate>
                    }
                  />
                  <Route
                    path="results"
                    element={
                      <RoleGate allow={["student"]}>
                        <ResultsPage />
                      </RoleGate>
                    }
                  />
                  <Route
                    path="activity"
                    element={
                      <RoleGate allow={ADMIN_ROLES}>
                        <ActivityPage />
                      </RoleGate>
                    }
                  />
                  <Route
                    path="settings"
                    element={
                      <RoleGate allow={ADMIN_ROLES}>
                        <SettingsPage />
                      </RoleGate>
                    }
                  />
                  <Route path="account" element={<AccountPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Route>
              </Route>
            </Routes>
          </SchoolProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

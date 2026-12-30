import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { describeError } from "../lib/errors";
import type { UserRole } from "../lib/types";
import { FullPageLoading } from "./States";
import { Icon } from "./Icon";

export function RequireAuth() {
  const { status, profile, error, reloadProfile, signOut } = useAuth();
  const location = useLocation();

  if (status === "loading") return <FullPageLoading />;

  if (status === "error") {
    return (
      <div className="full-page-state">
        <span className="empty-icon error-icon">
          <Icon name="alert" size={24} />
        </span>
        <h1>Could not load your account</h1>
        <p>{error ?? describeError(null)}</p>
        <div className="inline-actions">
          <button type="button" className="btn btn-primary" onClick={() => void reloadProfile()}>
            Try again
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </div>
    );
  }

  if (!profile) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}

export function RoleGate({
  allow,
  children,
}: {
  allow: UserRole[];
  children: React.ReactNode;
}) {
  const { profile } = useAuth();
  if (!profile) return null;
  if (!allow.includes(profile.role)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

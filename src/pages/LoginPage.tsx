import { useEffect, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { SchoolLogo } from "../components/SchoolLogo";
import { Icon } from "../components/Icon";
import { useAuth } from "../lib/auth";
import { supabaseHost } from "../lib/config";
import { normalizeSchoolId, isValidSchoolId } from "../../supabase/functions/_shared/schoolId";

export function LoginPage() {
  const { profile, error: authError, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [schoolId, setSchoolId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const from = (location.state as { from?: string } | null)?.from;

  useEffect(() => {
    if (profile) navigate(from && from !== "/login" ? from : "/", { replace: true });
  }, [profile, from, navigate]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!isValidSchoolId(schoolId)) {
      setError("Enter the School ID issued by the school: 4–20 letters, numbers, hyphens or underscores.");
      return;
    }
    if (!password) {
      setError("Enter your password.");
      return;
    }

    setSubmitting(true);
    try {
      await signIn(normalizeSchoolId(schoolId), password);
      navigate(from && from !== "/login" ? from : "/", { replace: true });
    } catch (signInError) {
      setError(signInError instanceof Error ? signInError.message : "Sign-in failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-brand">
        <div className="login-brand-inner">
          <div className="login-brand-mark">
            <SchoolLogo className="login-logo" />
            <div>
              <p className="brand-kicker">School ERP</p>
              <h1>One school.<br />One clear record.</h1>
            </div>
          </div>
          <p className="brand-copy">
            Daily attendance, exam marks and report cards for the pilot class — kept in one
            secure school workspace.
          </p>
          <ul className="brand-points">
            <li>
              <Icon name="students" size={18} />
              Student and staff records managed by the school office
            </li>
            <li>
              <Icon name="attendance" size={18} />
              Class-wise attendance with an audit trail
            </li>
            <li>
              <Icon name="results" size={18} />
              Exam-wise results for each student
            </li>
          </ul>
          <p className="brand-footnote">Internal school system · Authorised accounts only</p>
        </div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          <div className="login-mobile-brand">
            <SchoolLogo className="login-logo" />
            <span>School ERP</span>
          </div>

          <p className="eyebrow">Secure sign-in</p>
          <h2>Welcome back</h2>
          <p className="login-description">
            Use the permanent School ID and password issued to you by the school office.
          </p>

          {error ? (
            <div className="alert alert-error" role="alert">
              <span className="alert-icon">
                <Icon name="alert" size={18} />
              </span>
              <div className="alert-content">{error}</div>
            </div>
          ) : null}

          {!error && authError && !profile ? (
            <div className="alert alert-warning" role="status">
              <span className="alert-icon">
                <Icon name="alert" size={18} />
              </span>
              <div className="alert-content">{authError}</div>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} noValidate>
            <div className="form-field">
              <label htmlFor="school-id">School ID</label>
              <input
                id="school-id"
                name="schoolId"
                className="school-id-input"
                value={schoolId}
                onChange={(event) => setSchoolId(event.target.value)}
                placeholder="e.g. PILOT-001"
                autoComplete="username"
                inputMode="text"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                maxLength={20}
                required
                disabled={submitting}
              />
            </div>

            <div className="form-field">
              <label htmlFor="password">Password</label>
              <div className="input-with-action">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  required
                  disabled={submitting}
                />
                <button
                  type="button"
                  className="input-action"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  <Icon name={showPassword ? "eyeOff" : "eye"} size={18} />
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={submitting}>
              {submitting ? <span className="spinner spinner-sm" aria-hidden="true" /> : null}
              {submitting ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <div className="login-help">
            <p>
              <strong>No public sign-up.</strong> Accounts are created only by the school office and
              linked to an existing student or staff record.
            </p>
            <p>
              Forgotten password? Ask the school office for an approved administrator-assisted
              reset. Email recovery is not configured.
            </p>
          </div>

          <p className="connection-note">Connected to {supabaseHost() || "Supabase"}</p>
        </div>
      </section>
    </main>
  );
}

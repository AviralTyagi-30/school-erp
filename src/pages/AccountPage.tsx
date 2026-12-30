import { useState, type FormEvent } from "react";
import { Alert } from "../components/Alert";
import { Badge } from "../components/Badge";
import { PageHeader } from "../components/PageHeader";
import { Icon } from "../components/Icon";
import { fetchClasses } from "../lib/api";
import { useAuth } from "../lib/auth";
import { classLabel, initials, roleLabel } from "../lib/format";
import { useToast } from "../lib/toast";
import { useAsyncData } from "../lib/useAsyncData";

export function AccountPage() {
  const { profile, changePassword, signOut } = useAuth();
  const toast = useToast();
  const classes = useAsyncData(
    () => (profile?.role === "student" ? fetchClasses() : Promise.resolve([])),
    [profile?.role],
  );

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!profile) return null;

  const classInfo = classes.data?.find((item) => item.id === profile.class_id);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (!currentPassword) {
      setError("Enter your current password.");
      return;
    }
    if (newPassword.length < 10) {
      setError("Use a new password of at least 10 characters.");
      return;
    }
    if (new TextEncoder().encode(newPassword).length > 72) {
      setError("Password must be 72 bytes or fewer.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The two new passwords do not match.");
      return;
    }
    if (newPassword === currentPassword) {
      setError("Choose a new password that is different from the current one.");
      return;
    }

    setSaving(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Your password has been changed.");
    } catch (changeError) {
      setError(changeError instanceof Error ? changeError.message : "Could not change the password.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Account"
        title="My account"
        description="Your school-issued identity and password settings."
      />

      <div className="account-grid">
        <section className="panel account-card">
          <div className="account-identity">
            <span className="avatar avatar-large">{initials(profile.full_name)}</span>
            <div>
              <h2>{profile.full_name}</h2>
              <p className="muted">School ID {profile.school_id}</p>
              <Badge tone={profile.role === "student" ? "navy" : "maroon"}>
                {roleLabel(profile.role)}
              </Badge>
            </div>
          </div>

          <dl className="record-details">
            <div>
              <dt>School ID</dt>
              <dd>{profile.school_id}</dd>
            </div>
            <div>
              <dt>Role</dt>
              <dd>{roleLabel(profile.role)}</dd>
            </div>
            {profile.role === "student" ? (
              <div>
                <dt>Class</dt>
                <dd>{classInfo ? classLabel(classInfo) : "Not available"}</dd>
              </div>
            ) : null}
            <div>
              <dt>Sign-in method</dt>
              <dd>School ID + password</dd>
            </div>
          </dl>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void signOut()}
          >
            <Icon name="logout" size={17} />
            Sign out
          </button>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Password</p>
              <h2>Change password</h2>
            </div>
          </div>

          <Alert kind="info" title="Password recovery">
            Email recovery is not configured. If you forget your password, ask the school office for
            an administrator-assisted reset. No recovery email is sent by this app.
          </Alert>

          <form onSubmit={handleSubmit} noValidate>
            {error ? <Alert kind="error">{error}</Alert> : null}
            <div className="form-field">
              <label htmlFor="current-password">Current password</label>
              <input
                id="current-password"
                type="password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                autoComplete="current-password"
              />
            </div>
            <div className="form-field">
              <label htmlFor="new-password">New password</label>
              <input
                id="new-password"
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                autoComplete="new-password"
                minLength={10}
              />
              <p className="field-hint">At least 10 characters. Avoid names or obvious dates.</p>
            </div>
            <div className="form-field">
              <label htmlFor="confirm-password">Confirm new password</label>
              <input
                id="confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <span className="spinner spinner-sm" aria-hidden="true" /> : null}
              {saving ? "Changing password…" : "Change password"}
            </button>
          </form>
        </section>
      </div>
    </>
  );
}

import { useEffect, useState, type FormEvent } from "react";
import { Alert } from "../components/Alert";
import { Badge } from "../components/Badge";
import { PageHeader } from "../components/PageHeader";
import { ErrorState, Loading } from "../components/States";
import { Icon } from "../components/Icon";
import { fetchSettings, updateSettings } from "../lib/api";
import { useSchool } from "../lib/school";
import { useToast } from "../lib/toast";
import { useAsyncData } from "../lib/useAsyncData";

export function SettingsPage() {
  const toast = useToast();
  const school = useSchool();
  const settings = useAsyncData(fetchSettings, []);
  const [schoolName, setSchoolName] = useState("");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!settings.data) return;
    setSchoolName(settings.data.school_name ?? "");
    setTimezone(settings.data.school_timezone);
  }, [settings.data]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!timezone.trim()) {
      setError("School timezone is required.");
      return;
    }
    setSaving(true);
    try {
      await updateSettings({ school_name: schoolName, school_timezone: timezone });
      toast.success("School settings saved.");
      await school.reload();
      settings.reload();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save settings.");
    } finally {
      setSaving(false);
    }
  }

  if (settings.loading && !settings.data) return <Loading label="Loading school settings…" />;
  if (settings.error) return <ErrorState message={settings.error} onRetry={settings.reload} />;

  return (
    <>
      <PageHeader
        eyebrow="School office"
        title="School settings"
        description="Basic details for this single-school installation."
      />

      <div className="settings-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Identity</p>
              <h2>School details</h2>
            </div>
          </div>
          <form onSubmit={handleSubmit} noValidate>
            {error ? <Alert kind="error">{error}</Alert> : null}
            <div className="form-field">
              <label htmlFor="school-name">School name</label>
              <input
                id="school-name"
                value={schoolName}
                onChange={(event) => setSchoolName(event.target.value)}
                placeholder="Shown in the sidebar and report context"
                maxLength={120}
              />
              <p className="field-hint">Leave blank to use the generic “School ERP” name.</p>
            </div>
            <div className="form-field">
              <label htmlFor="school-timezone">School timezone</label>
              <input
                id="school-timezone"
                value={timezone}
                onChange={(event) => setTimezone(event.target.value)}
                placeholder="Asia/Kolkata"
                spellCheck={false}
              />
              <p className="field-hint">
                IANA timezone used to decide what “today” means for attendance corrections, e.g.{" "}
                <code>Asia/Kolkata</code>. The database rejects invalid names.
              </p>
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <span className="spinner spinner-sm" aria-hidden="true" /> : null}
              {saving ? "Saving…" : "Save settings"}
            </button>
          </form>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Before real data</p>
              <h2>Security setup reminders</h2>
            </div>
            <Badge tone="warning">Needs school review</Badge>
          </div>
          <ul className="checklist">
            <li>
              <Icon name="shield" size={18} />
              <span>
                Disable public sign-ups in Supabase Authentication settings. The app never offers
                sign-up, but this dashboard setting must also be off.
              </span>
            </li>
            <li>
              <Icon name="key" size={18} />
              <span>
                Deploy the <code>provision-account</code> and <code>reset-password</code> Edge
                Functions. Without them, administrators cannot issue logins or reset passwords.
              </span>
            </li>
            <li>
              <Icon name="account" size={18} />
              <span>
                Approval of the account-recovery process is still required. There is no email inbox
                or self-service email reset in this release.
              </span>
            </li>
            <li>
              <Icon name="clock" size={18} />
              <span>
                Agree how long login sessions should last and review Supabase rate-limit settings
                before real use.
              </span>
            </li>
            <li>
              <Icon name="shield" size={18} />
              <span>
                Have the school review the RLS policies, audit retention, data-protection rules and
                staff onboarding process. This app has not been certified production-ready.
              </span>
            </li>
          </ul>
        </section>
      </div>
    </>
  );
}

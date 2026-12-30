import { configProblems, isConfigured, supabaseHost } from "../lib/config";
import { SchoolLogo } from "./SchoolLogo";
import { Icon } from "./Icon";

export function SetupRequired() {
  return (
    <main className="setup-page">
      <section className="setup-card">
        <div className="brand-row">
          <SchoolLogo className="school-logo" />
          <div>
            <p className="eyebrow">School ERP</p>
            <h1>Supabase setup is not complete</h1>
          </div>
        </div>

        <p className="setup-lead">
          The application is built, but it is intentionally locked until a Supabase project is
          connected. No login, student record, attendance or marks page is available in this state.
        </p>

        <div className="alert alert-warning" role="status">
          <span className="alert-icon">
            <Icon name="alert" size={18} />
          </span>
          <div className="alert-content">
            <strong>Missing configuration</strong>
            <ul className="plain-list">
              {configProblems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          </div>
        </div>

        <ol className="setup-steps">
          <li>
            Create a Supabase project, then copy the project URL and the public anon (publishable)
            key from <strong>Project Settings → API</strong>.
          </li>
          <li>
            In this project, copy <code>.env.example</code> to <code>.env.local</code> and replace
            the two placeholder values. Only the public anon key belongs here.
          </li>
          <li>
            Apply the SQL files in <code>supabase/migrations</code>, deploy the Edge Functions, and
            create the first admin account by following <code>README.md</code>.
          </li>
          <li>Restart the development server with <code>npm run dev</code>.</li>
        </ol>

        <div className="setup-note">
          <Icon name="shield" size={18} />
          <span>
            Never put a <code>service_role</code> key, database password or private token in this
            website&apos;s environment file.
          </span>
        </div>

        <div className="setup-meta">
          <span>
            Status: <strong>not configured</strong>
          </span>
          {isConfigured && supabaseHost() ? <span>Host: {supabaseHost()}</span> : null}
        </div>
      </section>
    </main>
  );
}

# School ERP (pilot)

A small, single-school ERP for one pilot class (up to 60 students). Built with
React, TypeScript, Vite and Supabase.

It covers the essentials only:

- Student, teacher, class, subject and teacher-assignment records
- Class-wise daily attendance
- Exam-wise marks entry
- Each student's own exam-wise results

It deliberately does **not** include fees, homework, assignments, notices,
calendars, general reports, parent logins, AI features, multi-school support or
marketing pages.

> **Status:** the application is complete and builds, but it is not connected to
> a Supabase project yet. Until you follow the setup below, the app shows a
> "Supabase setup is not complete" screen and keeps every protected page locked.
> It never fakes a login.

---

## Roles

| Role | Can do |
| --- | --- |
| **Student** | See only their own profile, own attendance and own published results |
| **Teacher** | Take attendance and enter marks for the classes/subjects assigned to them |
| **Principal** | Read the whole school; correct older attendance; publish exams; manage records and accounts |
| **Office / Admin** | Same operational scope as Principal for this pilot |

Roles and access are enforced in the database with Row Level Security and
audited RPCs. Hiding a button in the UI is never the only protection.

There is no public sign-up. The school office creates staff/student records,
then creates a login for them from the **Students** or **Teachers** page.

---

## Requirements

- **Node.js 20 or newer** and npm
- A **Supabase** account and project (the free tier is enough for the pilot)
- Optional: the Supabase CLI for migrations and Edge Function deployment
- Optional: Docker only if you want to run Supabase locally

This project was built and tested with Node 26 and npm 11.

---

## 1. Install dependencies

```bash
npm install
```

## 2. Create the Supabase project

1. Go to <https://supabase.com/dashboard> and create a new project.
2. Wait for the database to finish provisioning.
3. Open **Project Settings → API** for the Project URL and
   **Project Settings → API Keys** for the **Publishable key**.
   - Project URL shape: `https://<project-ref>.supabase.co` (no `/rest/v1` suffix)
   - Publishable key starts with `sb_publishable_`; older projects may show an **anon** key instead.

Never copy the `service_role` key into this app. It is only used inside the
Supabase Edge Functions, where Supabase injects it automatically.

## 3. Configure the app

```bash
cp .env.example .env.local
```

Edit `.env.local`:

```dotenv
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your public publishable or anon key>
```

`VITE_SUPABASE_ANON_KEY` keeps its legacy name. Paste the publishable key
(`sb_publishable_...`) or the older anon key there. Do not rename the variable.

These are the only two values the browser needs. `.env.local` is git-ignored.
If either value is missing or still a placeholder, the app shows the setup
screen instead of the login form.

## 4. Create the database

Apply the migrations **in filename order**:

1. `supabase/migrations/20261029090000_initial_schema.sql`
2. `supabase/migrations/20261029090100_functions_triggers.sql`
3. `supabase/migrations/20261029090200_rls.sql`
4. `supabase/migrations/20261029090300_rpc.sql`
5. `supabase/migrations/20261107090000_harden_function_grants.sql`

### Option A — Supabase CLI (recommended)

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npm run db:push
```

### Option B — SQL Editor

Open **SQL Editor** in the Supabase dashboard, paste each file in order and run
it. Do not skip or reorder files: later files depend on types and functions
created by earlier ones.

Do **not** run `supabase/seed.dev.sql` against a real school database. It is
fictional sample data for interface testing only and refuses to run once
students exist.

## 5. Create the first admin account

There is no sign-up screen, so the first account is created once, manually.

1. In **Authentication → Users**, click **Add user**.
2. Use the synthetic sign-in email for the School ID you want. School IDs are
   mapped to `<school-id-lowercase>@accounts.school.invalid`, for example
   `admin001@accounts.school.invalid`. The `.invalid` domain cannot receive
   email; it exists only because Supabase Auth requires an email-shaped login.
3. Set a strong password (at least 10 characters) and confirm the user.
4. Copy the new user's UUID.
5. Open `supabase/bootstrap_first_admin.sql`, replace the placeholders with the
   UUID, School ID and full name, then run it in the SQL Editor.

The script refuses to run if any profile already exists, so it cannot silently
overwrite real accounts.

Sign in at the app with the **School ID** (for example `ADMIN001`) and that
password. School IDs are case-insensitive when signing in.

## 6. Deploy the account Edge Functions

The app creates and resets logins through two Edge Functions. They verify the
caller is an active Principal/Admin before using the service-role key.

```bash
npx supabase functions deploy provision-account --project-ref <your-project-ref>
npx supabase functions deploy reset-password --project-ref <your-project-ref>
```

`SUPABASE_URL` and the project's API keys are provided by Supabase at runtime.
The functions support both the new `SUPABASE_PUBLISHABLE_KEYS` /
`SUPABASE_SECRET_KEYS` variables and the legacy `SUPABASE_ANON_KEY` /
`SUPABASE_SERVICE_ROLE_KEY` fallbacks. Do not put any of them in `.env.local`.

If you prefer the dashboard, create the functions there and paste the contents
of `supabase/functions/provision-account/index.ts`,
`supabase/functions/reset-password/index.ts` and the shared files in
`supabase/functions/_shared/`.

## 7. Dashboard auth settings

In **Authentication → Providers / Settings**, review:

- **Disable new user sign-ups** (the app has no public sign-up).
- Minimum password length: **10** or more.
- Email confirmations are irrelevant because the login emails are
  non-deliverable. Do not enable email-based password recovery.
- Set a sensible JWT/session lifetime for school devices.

## 8. Run the app

```bash
npm run dev
```

Open the URL Vite prints (usually <http://localhost:5173>).

Production build:

```bash
npm run build
npm run preview
```

Other useful scripts:

```bash
npm run typecheck        # TypeScript only
npm run functions:serve  # serve Edge Functions locally (needs Supabase CLI)
```

---

## First-day checklist

1. Sign in as the first admin.
2. Open **School settings** and set the school name and timezone.
3. Open **Academics**: create the class, subjects and teacher assignments.
4. Open **Teachers**: add teachers, assign classes/subjects, create their logins.
5. Open **Students**: add the pilot students and create their logins.
6. Open **Exams**: create an exam, add subjects and maximum marks.
7. Teachers take **Attendance** and enter **Marks**.
8. Publish the exam when marks are complete; students then see **Results**.

---

## How the important rules work

### Attendance

- Defaults to **today in the school's timezone**, as decided by the database
  (`school_today()`), not the device clock.
- Every active student in the class must be explicitly marked Present or Absent.
  An incomplete roster cannot be saved.
- **Mark all present / Mark all absent** fill the roster, but saving is still a
  separate, deliberate action.
- Unsaved changes are shown clearly; the Save button sits at the bottom.
- One record per student per date.
- Teachers may correct the current day. Older dates require Principal/Admin and
  a written reason.
- Every create/correction writes actor and timestamp into `attendance_audit`.

### Marks

- Numeric only, between 0 and the configured maximum for that exam subject.
- No scores are invented or pre-filled. Missing marks stay visibly missing.
- Save is explicit; unsaved edits are visible.
- One record per student, exam and subject.
- Every create/correction writes actor and timestamp into `marks_audit`.
- Publishing an exam locks its subjects, maximum marks and teacher mark edits.
  Unpublish first if a correction is genuinely needed.
- Report cards show every configured subject, total and percentage computed
  from configured maxima. There are no invented grades, ranks, pass/fail rules
  or absent-mark policies.

### Accounts

- Accounts are provisioned by an admin and linked to an existing staff or
  student record.
- School ID → Supabase Auth email mapping lives in
  `supabase/functions/_shared/schoolId.ts`. The Vite app imports the same file,
  so there is only one copy to keep correct.
- There is **no self-service password reset** and no recovery email. An admin
  resets a password from the student/teacher card in the app.
- Deactivating a record blocks new logins; it does not delete history.

---

## Project layout

```text
src/
  components/        shared UI (shell, guards, dialogs, states, logo)
  lib/               Supabase client, API calls, auth, config, formatting
  pages/             login, dashboards, students, teachers, academics,
                     exams, attendance, marks, results, activity, settings
  App.tsx            routes and role guards
  styles.css         design system and responsive rules
public/
  school-logo.png    school logo (replace with your own, or delete it)
supabase/
  migrations/        schema, triggers, RLS, audited RPCs
  functions/         provision-account, reset-password, shared helpers
  bootstrap_first_admin.sql
  seed.dev.sql       fictional dev data only
```

---

## Security notes for the school to review

These are operational decisions the school must own before real use:

- **Public sign-ups must stay disabled** in Supabase Auth. The first admin is
  created manually; everyone else is provisioned in-app.
- **Session lifetime and device policy.** Decide how long staff sessions last
  and whether shared office devices are allowed.
- **Rate limiting / abuse controls.** Supabase and your hosting provider offer
  rate limits; agree on values.
- **RLS and audit retention.** The migrations restrict access, but the school
  should review the policies and decide how long attendance/marks audit history
  is kept, and who can read it.
- **Data protection.** Student names, guardian phone numbers and results are
  personal data. Agree on who may export, print or share them.
- **Staff onboarding/offboarding.** Deactivate leavers promptly and rotate
  shared passwords.
- **Backups.** Enable and test Supabase backups before relying on the system.
- **Service-role key.** It must never appear in the browser, `.env.local`, git,
  screenshots or chat. It belongs only in Supabase Edge Functions.

---

## Known limitations / decisions still open

- **Account recovery is admin-assisted only.** There is no email path because
  sign-in uses synthetic `.invalid` addresses. Decide whether that is acceptable
  or whether the school wants a separate verified recovery email per user.
- **School ID ↔ Supabase Auth link.** The mapping is deterministic
  (`<school-id>@accounts.school.invalid`). Changing a School ID after an account
  exists requires a coordinated Auth email update; there is no UI for it yet.
- **One school, one pilot class.** The schema supports multiple classes and
  assignments, but there is no multi-school tenancy, promotion flow, timetable
  or academic-year rollover.
- **Localization.** All labels are English. Dates are displayed in a readable
  Indian format, but there is no Hindi UI yet.
- **Timezone.** The database stores one school timezone; attendance uses it.
  Exam dates and other date fields are plain dates and have no time component.
- **No end-to-end test against a real project has been run yet**, because no
  Supabase project was connected during development. SQL behavior was validated
  separately against PostgreSQL-compatible PGlite, and the UI was reviewed with
  mock data.
- **Bundle size.** The production bundle is ~617 kB (~172 kB gzipped), mostly
  React and Supabase. It is fine for a pilot; code splitting can come later.
- **No public deployment.** This repository has not been deployed or published.

---

## Troubleshooting

**"Supabase setup is not complete"**
: `.env.local` is missing, still contains placeholders, or the dev server was
started before the file was created. Fill in both values and restart `npm run dev`.

**Login says the credentials are wrong**
: Check the School ID is the one used when the Auth user was created, and that
the user is confirmed. The derived email must match exactly
`<school-id-lowercase>@accounts.school.invalid`.

**"Only the Principal or Admin can manage login accounts"**
: The signed-in profile is not `admin`/`principal`, is inactive, or is missing a
profile row. Re-run the bootstrap only for the very first account.

**Marks or attendance will not save**
: The roster may be incomplete, a value may exceed the configured maximum, the
exam may be published, or the date may be locked for teachers. The message shown
above the table explains which rule blocked the save.

**Edge Function returns 500 about missing configuration**
: The function was deployed without Supabase's runtime environment. Redeploy
from the project with the CLI; do not add the service-role key to the client.

-- ===========================================================================
-- FIRST ADMIN BOOTSTRAP — run once, manually, in the Supabase SQL Editor.
-- ===========================================================================
-- This is the only supported way to create the first Principal/Admin account.
-- Do not put real passwords in this file.
--
-- BEFORE RUNNING:
-- 1. In Supabase Dashboard -> Authentication -> Users, click "Add user".
-- 2. Use the synthetic sign-in email for the intended School ID:
--       <school-id-lowercase>@accounts.school.invalid
--    Example shape only: admin001@accounts.school.invalid
--    The .invalid domain cannot receive email and is used only because
--    Supabase Auth requires an email-shaped identifier.
-- 3. Set a strong password in the dashboard and confirm the user.
-- 4. Copy the new user's UUID and replace every <PLACEHOLDER> below.
-- 5. Run this script. It refuses to run if any profile already exists.
--
-- Sign-in in the app uses School ID + password; the app derives the same
-- synthetic email internally. Never store the password in SQL or git.
-- ===========================================================================

do $$
declare
  v_auth_user_id uuid := '<AUTH_USER_UUID>'::uuid;
  v_school_id text := '<ADMIN_SCHOOL_ID>';          -- e.g. ADMIN001 (uppercase)
  v_full_name text := '<ADMIN_FULL_NAME>';
  v_staff_id uuid;
begin
  if exists (select 1 from public.profiles) then
    raise exception 'Bootstrap refused: at least one account profile already exists.';
  end if;

  if not exists (select 1 from auth.users where id = v_auth_user_id) then
    raise exception 'Bootstrap refused: the auth user UUID does not exist. Create it in Authentication -> Users first.';
  end if;

  if v_school_id <> upper(v_school_id) then
    raise exception 'Bootstrap refused: the School ID must be uppercase.';
  end if;

  insert into public.staff (school_id, full_name, role, is_active)
  values (v_school_id, v_full_name, 'admin', true)
  returning id into v_staff_id;

  insert into public.profiles (id, role, staff_id, is_active)
  values (v_auth_user_id, 'admin', v_staff_id, true);

  update public.school_settings
  set school_name = coalesce(school_name, 'School ERP')
  where id = true;
end;
$$;

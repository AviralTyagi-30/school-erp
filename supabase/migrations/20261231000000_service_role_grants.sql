-- School ERP — grants for the trusted server-side Edge Function role.
-- The RLS migration restricted the browser roles (anon, authenticated) but
-- service_role ended up without DML access to the public tables, so the
-- account Edge Functions could not read or write profiles, students or staff
-- through their service client.

grant usage on schema public to service_role;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

alter default privileges in schema public
  grant all on tables to service_role;

alter default privileges in schema public
  grant all on sequences to service_role;

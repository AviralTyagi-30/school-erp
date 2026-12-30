import { requireAdmin, validateNewPassword } from "../_shared/admin.ts";
import { errorMessage, HttpError, jsonResponse, preflight } from "../_shared/http.ts";
import { schoolIdToAuthEmail } from "../_shared/schoolId.ts";

type Body = {
  kind?: "student" | "staff";
  recordId?: string;
  password?: string;
};

function parseBody(value: unknown): Required<Body> {
  if (!value || typeof value !== "object") {
    throw new HttpError(400, "Invalid request.");
  }
  const body = value as Body;
  if (body.kind !== "student" && body.kind !== "staff") {
    throw new HttpError(400, "Choose a student or staff record.");
  }
  if (
    typeof body.recordId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.recordId)
  ) {
    throw new HttpError(400, "Invalid school record.");
  }
  return {
    kind: body.kind,
    recordId: body.recordId,
    password: validateNewPassword(body.password),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight(req);
  if (req.method !== "POST") {
    return jsonResponse(req, { error: "Method not allowed." }, 405);
  }

  try {
    const caller = await requireAdmin(req);
    const body = parseBody(await req.json().catch(() => null));

    const table = body.kind === "student" ? "students" : "staff";
    const columns =
      body.kind === "student"
        ? "id, school_id, full_name, is_active"
        : "id, school_id, full_name, role, is_active";

    const { data: record, error: recordError } = await caller.service
      .from(table)
      .select(columns)
      .eq("id", body.recordId)
      .maybeSingle();

    if (recordError) {
      throw new HttpError(500, "Could not read the school record.");
    }
    if (!record) {
      throw new HttpError(404, "The school record was not found.");
    }
    if (!record.is_active) {
      throw new HttpError(409, "Activate the school record before creating a login.");
    }

    const role = body.kind === "student" ? "student" : record.role;
    if (role !== "student" && role !== "teacher" && role !== "principal" && role !== "admin") {
      throw new HttpError(409, "This staff role cannot have a login account.");
    }

    const linkColumn = body.kind === "student" ? "student_id" : "staff_id";
    const { data: existingProfile, error: profileLookupError } = await caller.service
      .from("profiles")
      .select("id")
      .eq(linkColumn, body.recordId)
      .maybeSingle();

    if (profileLookupError) {
      throw new HttpError(500, "Could not check the account link.");
    }
    if (existingProfile) {
      throw new HttpError(409, "This record already has a login account. Use Set new password instead.");
    }

    const email = schoolIdToAuthEmail(record.school_id);
    const { data: created, error: createError } = await caller.service.auth.admin.createUser({
      email,
      password: body.password,
      email_confirm: true,
    });

    if (createError || !created.user) {
      throw new HttpError(
        409,
        "The login could not be created. The School ID may already have an account; check Authentication -> Users.",
      );
    }

    const { error: linkError } = await caller.service.from("profiles").insert({
      id: created.user.id,
      role,
      student_id: body.kind === "student" ? body.recordId : null,
      staff_id: body.kind === "staff" ? body.recordId : null,
      is_active: true,
    });

    if (linkError) {
      // Do not leave an unusable auth user behind if link creation fails.
      await caller.service.auth.admin.deleteUser(created.user.id);
      throw new HttpError(409, "The account link failed. No login was created.");
    }

    return jsonResponse(req, { ok: true });
  } catch (error) {
    if (error instanceof HttpError) {
      return jsonResponse(req, { error: error.message }, error.status);
    }
    console.error("provision-account failed:", errorMessage(error));
    return jsonResponse(req, { error: "Could not create the login account." }, 500);
  }
});

import { requireAdmin, validateNewPassword } from "../_shared/admin.ts";
import { errorMessage, HttpError, jsonResponse, preflight } from "../_shared/http.ts";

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
    const { data: record, error: recordError } = await caller.service
      .from(table)
      .select("id, is_active")
      .eq("id", body.recordId)
      .maybeSingle();

    if (recordError) {
      throw new HttpError(500, "Could not read the school record.");
    }
    if (!record) {
      throw new HttpError(404, "The school record was not found.");
    }
    if (!record.is_active) {
      throw new HttpError(409, "Activate the school record before resetting its password.");
    }

    const linkColumn = body.kind === "student" ? "student_id" : "staff_id";
    const { data: profile, error: profileError } = await caller.service
      .from("profiles")
      .select("id, is_active")
      .eq(linkColumn, body.recordId)
      .maybeSingle();

    if (profileError) {
      throw new HttpError(500, "Could not read the linked account.");
    }
    if (!profile) {
      throw new HttpError(404, "This record does not have a login account yet.");
    }
    if (!profile.is_active) {
      throw new HttpError(409, "This login account is inactive.");
    }

    const { error: updateError } = await caller.service.auth.admin.updateUserById(profile.id, {
      password: body.password,
    });

    if (updateError) {
      throw new HttpError(500, "The password could not be changed. Check the school password policy.");
    }

    return jsonResponse(req, { ok: true });
  } catch (error) {
    if (error instanceof HttpError) {
      return jsonResponse(req, { error: error.message }, error.status);
    }
    console.error("reset-password failed:", errorMessage(error));
    return jsonResponse(req, { error: "Could not reset the password." }, 500);
  }
});

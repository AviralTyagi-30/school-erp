import { createClient } from "npm:@supabase/supabase-js@2";
import { HttpError } from "./http.ts";

export type AdminCaller = {
  userId: string;
  role: "principal" | "admin";
  service: ReturnType<typeof createClient>;
};

function readApiKey(jsonName: string, legacyName: string): string | null {
  const raw = Deno.env.get(jsonName);
  if (raw) {
    try {
      const keys = JSON.parse(raw) as Record<string, string>;
      const key = keys.default ?? Object.values(keys)[0];
      if (key) return key;
    } catch {
      // Fall through to the legacy variable below.
    }
  }
  return Deno.env.get(legacyName) ?? null;
}

export function createServiceClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = readApiKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) {
    throw new HttpError(500, "The server is missing its Supabase configuration.");
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function requireAdmin(req: Request): Promise<AdminCaller> {
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = readApiKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
  if (!url || !anonKey) {
    throw new HttpError(500, "The server is missing its Supabase configuration.");
  }

  const header = req.headers.get("Authorization") ?? "";
  const token = header.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    throw new HttpError(401, "You must be signed in.");
  }

  const authClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await authClient.auth.getUser(token);
  if (userError || !userData.user) {
    throw new HttpError(401, "Your session is invalid or has expired. Sign in again.");
  }

  const service = createServiceClient();
  const { data: profile, error: profileError } = await service
    .from("profiles")
    .select("role, is_active, staff_id")
    .eq("id", userData.user.id)
    .maybeSingle();

  if (profileError || !profile) {
    throw new HttpError(403, "Your account is not linked to a school profile.");
  }
  if (!profile.is_active || (profile.role !== "admin" && profile.role !== "principal")) {
    throw new HttpError(403, "Only the Principal or Admin can manage login accounts.");
  }

  // Deactivating a staff record must also revoke account-management powers,
  // even though the linked profile row remains active for audit history.
  const { data: staff, error: staffError } = await service
    .from("staff")
    .select("role, is_active")
    .eq("id", profile.staff_id)
    .maybeSingle();

  if (staffError || !staff || !staff.is_active || staff.role !== profile.role) {
    throw new HttpError(403, "Your staff record is inactive or no longer matches this account.");
  }

  return {
    userId: userData.user.id,
    role: profile.role,
    service,
  };
}

export function validateNewPassword(value: unknown): string {
  if (typeof value !== "string") {
    throw new HttpError(400, "Password is required.");
  }
  const bytes = new TextEncoder().encode(value).length;
  if (bytes < 10) {
    throw new HttpError(400, "Use a password of at least 10 characters.");
  }
  if (bytes > 72) {
    throw new HttpError(400, "Password must be 72 bytes or fewer.");
  }
  return value;
}

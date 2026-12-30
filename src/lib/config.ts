const rawUrl = (import.meta.env.VITE_SUPABASE_URL ?? "").trim();
const rawAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim();

function normalizeSupabaseUrl(value: string): string {
  return value
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/rest\/v1$/i, "")
    .replace(/\/+$/, "");
}

const supabaseUrl = normalizeSupabaseUrl(rawUrl);

function looksLikePlaceholder(value: string): boolean {
  const lowered = value.toLowerCase();
  return (
    value.length === 0 ||
    lowered.includes("your-project") ||
    lowered.includes("your-public") ||
    lowered.includes("placeholder") ||
    lowered.includes("example.com")
  );
}

function isValidUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export const env = {
  supabaseUrl,
  supabaseAnonKey: rawAnonKey,
};

export const configProblems: string[] = [];
if (looksLikePlaceholder(supabaseUrl) || !isValidUrl(supabaseUrl)) {
  configProblems.push("VITE_SUPABASE_URL is missing or still a placeholder.");
}
if (looksLikePlaceholder(rawAnonKey)) {
  configProblems.push("VITE_SUPABASE_ANON_KEY is missing or still a placeholder.");
}

export const isConfigured = configProblems.length === 0;

export function supabaseHost(): string {
  try {
    return new URL(env.supabaseUrl).host;
  } catch {
    return "";
  }
}

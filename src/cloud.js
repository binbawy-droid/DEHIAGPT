import { createClient } from "@supabase/supabase-js";

const url = String(import.meta.env.VITE_SUPABASE_URL || "").trim();
const key = String(import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "").trim();

export const cloudConfigured = Boolean(url && key && /^https:\/\//i.test(url));
export const supabase = cloudConfigured ? createClient(url, key, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: "pkce",
  },
  global: { headers: { "X-Client-Info": "dehiagpt-web/1.0.0" } },
}) : null;

export async function callDehiaApi(action, { method = "GET", body, query = {} } = {}) {
  if (!supabase) throw new Error("Cloud services are not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (or the legacy anon key).");
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!session?.access_token) throw new Error("Sign in with Google to use DEHIAGPT cloud services.");
  const params = new URLSearchParams({ action, ...query });
  const response = await fetch(url + "/functions/v1/dehiagpt-api?" + params.toString(), {
    method,
    headers: {
      apikey: key,
      Authorization: "Bearer " + session.access_token,
      "Content-Type": "application/json",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "DEHIAGPT cloud request failed (" + response.status + ").");
  return payload;
}

export async function checkDehiaVault() {
  if (!cloudConfigured) return { vaultConfigured: false, reason: "cloud-not-configured" };
  try {
    const response = await fetch(url + "/functions/v1/dehiagpt-api?action=health", {
      method: "GET",
      headers: { apikey: key },
    });
    const result = await response.json().catch(() => ({}));
    return { vaultConfigured: response.ok && result.vaultConfigured === true, reason: result.reason || (response.ok ? null : "health-check-failed") };
  } catch {
    return { vaultConfigured: false, reason: "health-check-unavailable" };
  }
}

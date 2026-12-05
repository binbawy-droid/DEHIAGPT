import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { getProviderDiscoveryConfig, normalizeProviderModels, getProviderChatConfig, normalizeCohereChat } from "./adapters.mjs";
import { validateProviderUrl, providerFetch, readJsonBody, validateChatMessages } from "./security.mjs";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "Content-Type": "application/json",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });

const ANTHROPIC_VERSION = "2023-06-01";
function providerHeaders(providerId: string, apiKey: string): Record<string, string> {
  return providerId === "anthropic"
    ? { "x-api-key": apiKey, "anthropic-version": ANTHROPIC_VERSION, "Content-Type": "application/json" }
    : { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" };
}
function anthropicMessages(messages: any[]) {
  const system = messages.filter((m) => m?.role === "system").map((m) => String(m.content ?? "")).join("\n");
  const converted = messages.filter((m) => m?.role === "user" || m?.role === "assistant")
    .map((m) => ({ role: m.role, content: String(m.content ?? "") }));
  return { system, messages: converted };
}

function bytesFromSecret(raw: string): Uint8Array {
  const value = raw.trim();
  if (/^[0-9a-fA-F]{64}$/.test(value)) {
    return new Uint8Array(value.match(/.{2}/g)!.map((x) => parseInt(x, 16)));
  }
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const decoded = atob(normalized);
  return Uint8Array.from(decoded, (c) => c.charCodeAt(0));
}

async function vaultKey(): Promise<CryptoKey> {
  const raw = Deno.env.get("DEHIAGPT_VAULT_MASTER_KEY");
  if (!raw) throw new Error("VAULT_NOT_CONFIGURED");
  const bytes = bytesFromSecret(raw);
  if (bytes.length !== 32) throw new Error("VAULT_KEY_MUST_BE_32_BYTES");
  return await crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}

const enc = new TextEncoder();
const dec = new TextDecoder();

async function encryptSecret(value: string): Promise<string> {
  const key = await vaultKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(value));
  const b64 = (v: Uint8Array) => btoa(String.fromCharCode(...v));
  return `v1.${b64(iv)}.${b64(new Uint8Array(encrypted))}`;
}

async function decryptSecret(value: string): Promise<string> {
  const parts = value.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") throw new Error("UNSUPPORTED_CIPHERTEXT_VERSION");
  const from64 = (v: string) => Uint8Array.from(atob(v), (c) => c.charCodeAt(0));
  const clear = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: from64(parts[1]) },
    await vaultKey(),
    from64(parts[2]),
  );
  return dec.decode(clear);
}

function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`MISSING_${name}`);
  return value;
}

async function db(path: string, method = "GET", body?: unknown, extra: Record<string,string> = {}) {
  const base = env("SUPABASE_URL");
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  const response = await fetch(`${base}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...extra,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`DATABASE_${response.status}: ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : [];
}

async function getUser(req: Request) {
  const authorization = req.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return null;
  const response = await fetch(`${env("SUPABASE_URL")}/auth/v1/user`, {
    headers: { apikey: env("SUPABASE_ANON_KEY"), Authorization: authorization },
  });
  if (!response.ok) return null;
  const user = await response.json();
  return user?.id ? user : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const user = await getUser(req);
    if (!user) return json({ error: "Authentication required" }, 401);
    const url = new URL(req.url);
    const action = url.searchParams.get("action") ?? "";
    const schemaHeaders = { "Accept-Profile": "dehiagpt", "Content-Profile": "dehiagpt" };

    if (req.method === "GET" && action === "free_models") {
      const freeModels: any[] = [
        { id: "free:llmfaucet:auto", provider_id: "llmfaucet-free", model_id: "auto", display_name: "Free · Auto (balanced)", base_url: "https://api.llmfaucet.dev/v1", is_free: true, capabilities: ["text"] },
        { id: "free:llmfaucet:auto:fast", provider_id: "llmfaucet-free", model_id: "auto:fast", display_name: "Free · Auto Fast", base_url: "https://api.llmfaucet.dev/v1", is_free: true, capabilities: ["text"] },
        { id: "free:llmfaucet:auto:smart", provider_id: "llmfaucet-free", model_id: "auto:smart", display_name: "Free · Auto Smart", base_url: "https://api.llmfaucet.dev/v1", is_free: true, capabilities: ["text"] },
        { id: "free:llmfaucet:auto:coding", provider_id: "llmfaucet-free", model_id: "auto:coding", display_name: "Free · Auto Coding", base_url: "https://api.llmfaucet.dev/v1", is_free: true, capabilities: ["text", "code"] },
      ];
      const discovered: any[] = [];
      const results = await Promise.allSettled([
        providerFetch("aihorde", "https://oai.aihorde.net/v1/models", {
          method: "GET",
          headers: { Authorization: "Bearer 0000000000", "X-Title": "DEHIAGPT" },
        }),
      ]);
      if (results[0].status === "fulfilled" && results[0].value.ok) {
        const payload = await results[0].value.json().catch(() => ({}));
        for (const item of (Array.isArray(payload?.data) ? payload.data : []).slice(0, 30)) {
          const workers = Number(item?.x_horde?.workers ?? 0);
          if (typeof item?.id !== "string" || !item.id || workers < 1) continue;
          discovered.push({
            id: "free:aihorde:" + encodeURIComponent(item.id),
            provider_id: "aihorde-free",
            model_id: item.id,
            display_name: "AI Horde · " + item.id,
            base_url: "https://oai.aihorde.net/v1",
            is_free: true,
            capabilities: ["text"],
            availability: workers + " online worker(s)",
          });
        }
      }
      return json({ models: [...freeModels, ...discovered], sources: { llmfaucet: "public", aihorde: discovered.length ? "available" : "temporarily_unavailable" } });
    }

    if (req.method === "GET" && action === "providers") {
      const rows = await db(`provider_keys?user_id=eq.${user.id}&select=id,provider_id,display_name,base_url,status,key_fingerprint,created_at,updated_at&order=created_at.desc`, "GET", undefined, schemaHeaders);
      return json({ providers: rows });
    }

    if (req.method === "POST" && action === "providers") {
      const input = await readJsonBody(req);
      const providerId = String(input.provider_id ?? "openai-compatible").slice(0, 80);
      const displayName = String(input.display_name ?? "").trim().slice(0, 100);
      const apiKey = String(input.api_key ?? "");
      const baseUrl = String(input.base_url ?? "").trim().replace(/\/$/, "");
      if (!displayName || apiKey.length < 8) return json({ error: "Provide a name and valid API key." }, 400);
      try { validateProviderUrl(providerId, baseUrl); }
      catch { return json({ error: "This provider endpoint is not in the approved provider host list." }, 400); }
      const ciphertext = await encryptSecret(apiKey);
      const fingerprint = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(apiKey))))
        .slice(0, 6).map((v) => v.toString(16).padStart(2, "0")).join("");
      const rows = await db("provider_keys", "POST", [{
        user_id: user.id, provider_id: providerId, display_name: displayName,
        base_url: baseUrl, encrypted_secret: ciphertext, encryption_version: 1,
        key_fingerprint: fingerprint, status: "active",
      }], schemaHeaders);
      return json({ provider: rows[0] ? {
        id: rows[0].id, provider_id: rows[0].provider_id, display_name: rows[0].display_name,
        base_url: rows[0].base_url, key_fingerprint: rows[0].key_fingerprint, status: rows[0].status,
      } : null }, 201);
    }

    if (req.method === "PATCH" && action === "providers") {
      const id = url.searchParams.get("id");
      if (!id) return json({ error: "Provider id required" }, 400);
      const input = await readJsonBody(req);
      const existing = await db(
        `provider_keys?id=eq.${encodeURIComponent(id)}&user_id=eq.${user.id}&select=id,provider_id,base_url`,
        "GET", undefined, schemaHeaders,
      );
      if (!existing.length) return json({ error: "Provider key not found" }, 404);
      const patch: Record<string, unknown> = {};
      if (input.display_name !== undefined) {
        const displayName = String(input.display_name).trim().replace(/[\r\n\t\u0000-\u001f\u007f]+/g, " ").slice(0, 100);
        if (!displayName) return json({ error: "Provider name is required." }, 400);
        patch.display_name = displayName;
      }
      if (input.base_url !== undefined) {
        const baseUrl = String(input.base_url).trim().replace(/\/$/, "");
        try { validateProviderUrl(String(existing[0].provider_id), baseUrl); }
        catch { return json({ error: "This provider endpoint is not in the approved provider host list." }, 400); }
        patch.base_url = baseUrl;
      }
      if (input.api_key !== undefined && String(input.api_key).length > 0) {
        const apiKey = String(input.api_key).trim();
        if (apiKey.length < 8 || apiKey.length > 8192) return json({ error: "API key length is invalid." }, 400);
        patch.encrypted_secret = await encryptSecret(apiKey);
        patch.encryption_version = 1;
        patch.key_fingerprint = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(apiKey))))
          .slice(0, 6).map((v) => v.toString(16).padStart(2, "0")).join("");
      }
      if (input.status !== undefined) {
        if (!["active", "disabled"].includes(String(input.status))) return json({ error: "Invalid provider status." }, 400);
        patch.status = String(input.status);
      }
      if (!Object.keys(patch).length) return json({ error: "No provider changes supplied." }, 400);
      const rows = await db(
        `provider_keys?id=eq.${encodeURIComponent(id)}&user_id=eq.${user.id}`,
        "PATCH", patch, schemaHeaders,
      );
      const saved = rows[0];
      return json({ provider: saved ? {
        id: saved.id, provider_id: saved.provider_id, display_name: saved.display_name,
        base_url: saved.base_url, key_fingerprint: saved.key_fingerprint, status: saved.status,
        updated_at: saved.updated_at,
      } : null });
    }

    if (req.method === "DELETE" && action === "providers") {
      const id = url.searchParams.get("id");
      if (!id) return json({ error: "Provider id required" }, 400);
      await db(`provider_keys?id=eq.${encodeURIComponent(id)}&user_id=eq.${user.id}`, "DELETE", undefined, schemaHeaders);
      return json({ deleted: true });
    }

    if (req.method === "GET" && action === "discover_models") {
      const providerKeyId = url.searchParams.get("provider_key_id");
      if (!providerKeyId) return json({ error: "Provider id required" }, 400);
      const providers = await db(
        `provider_keys?id=eq.${encodeURIComponent(providerKeyId)}&user_id=eq.${user.id}&select=id,provider_id,base_url,encrypted_secret,status`,
        "GET", undefined, schemaHeaders,
      );
      if (!providers.length || providers[0].status !== "active") {
        return json({ error: "Provider key not found or inactive" }, 404);
      }
      const rawBaseUrl = String(providers[0].base_url ?? "");
      const baseUrl = rawBaseUrl.endsWith("/") ? rawBaseUrl.slice(0, -1) : rawBaseUrl;
      if (!baseUrl.toLowerCase().startsWith("https://")) return json({ error: "Provider URL must use HTTPS" }, 400);
      const apiKey = await decryptSecret(providers[0].encrypted_secret);
      const providerId = String(providers[0].provider_id ?? "");
      let discovery;
      try { discovery = getProviderDiscoveryConfig(providerId, baseUrl, apiKey); }
      catch (error) { return json({ error: error instanceof Error ? error.message : "Invalid provider configuration" }, 400); }
      const upstream = await providerFetch(providerId, discovery.url, {
        method: "GET",
        headers: discovery.headers,
      });
      const raw = await upstream.text();
      let payload: any = {};
      try { payload = JSON.parse(raw); } catch { payload = {}; }
      if (!upstream.ok) {
        return json({ error: `Provider model discovery failed (${upstream.status}). Check the key and provider settings.` }, 502);
      }
      const discovered = normalizeProviderModels(providerId, payload);
      return json({ models: discovered, count: discovered.length });
    }

    if (req.method === "GET" && action === "models") {
      const rows = await db(`models?user_id=eq.${user.id}&select=id,provider_key_id,provider_id,model_id,display_name,base_url,capabilities,is_favorite,created_at&order=created_at.desc`, "GET", undefined, schemaHeaders);
      return json({ models: rows });
    }

    if (req.method === "POST" && action === "models") {
      const input = await readJsonBody(req);
      const providerKeyId = String(input.provider_key_id ?? "");
      const linked = await db(`provider_keys?id=eq.${encodeURIComponent(providerKeyId)}&user_id=eq.${user.id}&select=id,provider_id,base_url`, "GET", undefined, schemaHeaders);
      if (!linked.length) return json({ error: "Provider not found" }, 404);
      const modelId = String(input.model_id ?? "").trim().slice(0, 160);
      const displayName = String(input.display_name ?? modelId).trim().slice(0, 160);
      if (!modelId) return json({ error: "Model ID required" }, 400);
      const rows = await db("models", "POST", [{
        user_id: user.id, provider_key_id: linked[0].id, provider_id: linked[0].provider_id,
        model_id: modelId, display_name: displayName, base_url: linked[0].base_url,
      }], schemaHeaders);
      return json({ model: rows[0] }, 201);
    }

    if (req.method === "POST" && action === "chat") {
      const input = await readJsonBody(req);
      const modelId = String(input.model_id ?? "");
      let messages;
      try { messages = validateChatMessages(input.messages); }
      catch (error) {
        const code = error instanceof Error ? error.message : "";
        return json({ error: code === "REQUEST_TOO_LARGE" ? "Chat request is too large." : "Messages must contain 1–40 valid text messages." }, code === "REQUEST_TOO_LARGE" ? 413 : 400);
      }
      if (!modelId || !messages.length) return json({ error: "Model and messages are required" }, 400);
      const freeProvider = String(input.provider_id ?? "");
      if (freeProvider === "llmfaucet-free" || freeProvider === "aihorde-free") {
        const isHorde = freeProvider === "aihorde-free";
        const upstream = await providerFetch(
          isHorde ? "aihorde" : "llmfaucet",
          isHorde ? "https://oai.aihorde.net/v1/chat/completions" : "https://api.llmfaucet.dev/v1/chat/completions",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(isHorde ? { Authorization: "Bearer 0000000000", "X-Title": "DEHIAGPT", "Client-Agent": "DEHIAGPT:1.0" } : {}),
            },
            body: JSON.stringify({
              model: modelId.slice(0, 160),
              messages,
              stream: false,
              max_tokens: 1024,
            }),
          },
          isHorde ? 120_000 : 45_000,
        );
        const raw = await upstream.text();
        if (!upstream.ok) {
          const detail = upstream.status === 429 ? "The free model is rate-limited. Wait and retry." :
            upstream.status === 503 ? "No free workers are currently available for this model." :
            "The free model service could not complete the request (" + upstream.status + ").";
          return json({ error: detail }, upstream.status === 429 ? 429 : 502);
        }
        let payload: any = {};
        try { payload = JSON.parse(raw); } catch { return json({ error: "The free model returned an invalid response." }, 502); }
        return json(payload);
      }
      const models = await db(`models?id=eq.${encodeURIComponent(modelId)}&user_id=eq.${user.id}&select=id,model_id,base_url,provider_key_id,provider_id`, "GET", undefined, schemaHeaders);
      if (!models.length || !models[0].provider_key_id) return json({ error: "Model not found" }, 404);
      const providers = await db(`provider_keys?id=eq.${encodeURIComponent(models[0].provider_key_id)}&user_id=eq.${user.id}&select=encrypted_secret,base_url,status,provider_id`, "GET", undefined, schemaHeaders);
      if (!providers.length || providers[0].status !== "active") return json({ error: "Provider key unavailable" }, 400);
      const apiKey = await decryptSecret(providers[0].encrypted_secret);
      const baseUrl = String(providers[0].base_url ?? models[0].base_url ?? "").replace(/\/$/, "");
      const providerId = String(providers[0].provider_id ?? models[0].provider_id ?? "");
      if (providerId === "anthropic") {
        const converted = anthropicMessages(messages);
        const upstream = await providerFetch(providerId, `${baseUrl}/messages`, {
          method: "POST",
          headers: providerHeaders(providerId, apiKey),
          body: JSON.stringify({
            model: models[0].model_id,
            max_tokens: 2048,
            ...(converted.system ? { system: converted.system } : {}),
            messages: converted.messages,
          }),
        });
        const raw = await upstream.text();
        let payload: any = {};
        try { payload = JSON.parse(raw); } catch { /* preserve provider error status */ }
        if (!upstream.ok) {
          return json({ error: `Anthropic request failed (${upstream.status}). Check the key and model access.` }, 502);
        }
        const content = Array.isArray(payload?.content) ? payload.content
          .filter((block: any) => block?.type === "text").map((block: any) => block.text).join("\n") : "";
        return json({ choices: [{ message: { role: "assistant", content } }], provider: "anthropic", model: payload?.model ?? models[0].model_id });
      }
      if (providerId === "cohere" || providerId === "cloudflare") {
        let request;
        try { request = getProviderChatConfig(providerId, baseUrl, apiKey, models[0].model_id, messages); }
        catch (error) { return json({ error: error instanceof Error ? error.message : "Invalid provider configuration" }, 400); }
        const upstream = await providerFetch(providerId, request.url, {
          method: "POST",
          headers: request.headers,
          body: JSON.stringify(request.body),
        });
        const raw = await upstream.text();
        let payload: any = {};
        try { payload = JSON.parse(raw); } catch { /* provider error response */ }
        if (!upstream.ok) {
          return json({ error: `${providerId} request failed (${upstream.status}). Check the key and model access.` }, 502);
        }
        if (providerId === "cohere") return json(normalizeCohereChat(payload, models[0].model_id));
        return new Response(raw, {
          status: upstream.status,
          headers: { ...cors, "Content-Type": upstream.headers.get("Content-Type") ?? "application/json" },
        });
      }
      const upstream = await providerFetch(providerId, `${baseUrl}/chat/completions`, {
        method: "POST",
        headers: providerHeaders(providerId, apiKey),
        body: JSON.stringify({ model: models[0].model_id, messages, stream: false }),
      });
      const payload = await upstream.text();
      if (!upstream.ok) return json({ error: `${providerId} request failed (${upstream.status}). Check the key and model access.` }, 502);
      return new Response(payload, {
        status: upstream.status,
        headers: { ...cors, "Content-Type": upstream.headers.get("Content-Type") ?? "application/json" },
      });
    }

    return json({ error: "Unknown action" }, 404);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Internal error";
    if (message === "VAULT_NOT_CONFIGURED") return json({ error: "Vault encryption is not configured. Provider keys are not accepted yet." }, 503);
    if (message.includes("VAULT_KEY_MUST_BE_32_BYTES")) return json({ error: "Vault encryption configuration is invalid." }, 503);
    if (message === "REQUEST_TOO_LARGE") return json({ error: "Request body is too large." }, 413);
    if (message === "INVALID_JSON") return json({ error: "Request body must be valid JSON." }, 400);
    console.error("dehiagpt-api", message);
    return json({ error: "Request could not be completed" }, 500);
  }
});

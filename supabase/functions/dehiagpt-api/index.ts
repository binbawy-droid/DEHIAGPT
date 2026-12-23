import { getProviderDiscoveryConfig, normalizeProviderModels, getProviderChatConfig, normalizeCohereChat } from "./adapters.mjs";

const DEFAULT_ALLOWED_ORIGINS = [
  "https://dehiagpt.vercel.app",
  "https://dehiagpt-binbawy-1078.vercel.app",
  "https://dehiagpt-git-main-binbawy-1078.vercel.app",
  "https://binbawy-tech-ug.vercel.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];
function corsHeaders(req: Request): Record<string, string> {
  const configured = (Deno.env.get("DEHIAGPT_ALLOWED_ORIGINS") ?? "")
    .split(",").map((value) => value.trim()).filter(Boolean);
  const allowed = new Set([...DEFAULT_ALLOWED_ORIGINS, ...configured]);
  const origin = req.headers.get("Origin") ?? "";
  return {
    ...(allowed.has(origin) ? { "Access-Control-Allow-Origin": origin } : {}),
    "Vary": "Origin",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Max-Age": "600",
    "Content-Type": "application/json",
  };
}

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
function defaultApiKey(jsonName: string, legacyName: string): string {
  const raw = Deno.env.get(jsonName);
  if (raw) {
    try {
      const keys = JSON.parse(raw);
      const selected = keys?.default ?? Object.values(keys ?? {})[0];
      if (typeof selected === "string" && selected) return selected;
    } catch {
      throw new Error(`INVALID_${jsonName}`);
    }
  }
  return env(legacyName);
}
function serviceApiKey(): string {
  return defaultApiKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
}
function publishableApiKey(): string {
  return defaultApiKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
}

async function db(path: string, method = "GET", body?: unknown, extra: Record<string,string> = {}) {
  const base = env("SUPABASE_URL");
  const key = serviceApiKey();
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
    headers: { apikey: publishableApiKey(), Authorization: authorization },
  });
  if (!response.ok) return null;
  const user = await response.json();
  return user?.id ? user : null;
}

Deno.serve(async (req: Request) => {
  const cors = corsHeaders(req);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: cors });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);
  if (req.method === "GET" && url.searchParams.get("action") === "health") {
    try {
      await vaultKey();
      return json({ status: "ok", vaultConfigured: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      return json({ status: "degraded", vaultConfigured: false, reason: message === "VAULT_NOT_CONFIGURED" ? "missing" : "invalid" }, 503);
    }
  }
  try {
    const user = await getUser(req);
    if (!user) return json({ error: "Authentication required" }, 401);
    const action = url.searchParams.get("action") ?? "";
    const schemaHeaders = { "Accept-Profile": "dehiagpt", "Content-Profile": "dehiagpt" };

    if (req.method === "GET" && action === "chats") {
      const conversations = await db(
        `conversations?user_id=eq.${user.id}&select=id,title,created_at,updated_at&order=updated_at.desc&limit=40`,
        "GET", undefined, schemaHeaders,
      );
      const chats = await Promise.all(conversations.map(async (conversation: any) => {
        const rows = await db(
          `messages?conversation_id=eq.${conversation.id}&user_id=eq.${user.id}&select=id,role,content,created_at&order=created_at.asc&limit=100`,
          "GET", undefined, schemaHeaders,
        );
        return {
          id: conversation.id,
          title: conversation.title || "New chat",
          messages: rows.map((row: any) => ({ id: row.id, role: row.role, content: row.content || "" })),
        };
      }));
      return json({ chats });
    }

    if (req.method === "POST" && action === "chats") {
      const input = await req.json();
      const chats = Array.isArray(input?.chats) ? input.chats.slice(0, 40) : [];
      const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      const normalizedChats = chats.filter((chat: any) => uuidPattern.test(String(chat?.id ?? ""))).map((chat: any) => ({
        id: String(chat.id),
        title: String(chat?.title ?? "New chat").trim().slice(0, 100) || "New chat",
        messages: (Array.isArray(chat?.messages) ? chat.messages : [])
          .filter((message: any) => ["system", "user", "assistant"].includes(message?.role))
          .slice(-100)
          .map((message: any) => ({
            id: uuidPattern.test(String(message?.id ?? "")) ? String(message.id) : crypto.randomUUID(),
            role: message.role,
            content: String(message.content ?? "").slice(0, 100000),
          })),
      }));
      const totalBytes = normalizedChats.reduce((total: number, chat: any) =>
        total + chat.messages.reduce((sum: number, message: any) =>
          sum + new TextEncoder().encode(message.content).length, 0), 0);
      if (totalBytes > 3 * 1024 * 1024) return json({ error: "Chat sync payload exceeds the 3 MB limit." }, 413);

      let saved = 0;
      for (const chat of normalizedChats) {
        const existing = await db(
          `conversations?id=eq.${chat.id}&select=id,user_id`,
          "GET", undefined, schemaHeaders,
        );
        if (existing.length && existing[0].user_id !== user.id) {
          return json({ error: "Conversation ownership conflict." }, 403);
        }
        await db("conversations?on_conflict=id", "POST", [{
          id: chat.id, user_id: user.id, title: chat.title, updated_at: new Date().toISOString(),
        }], { ...schemaHeaders, Prefer: "resolution=merge-duplicates,return=representation" });
        const messages = chat.messages.map((message: any) => ({
          conversation_id: chat.id,
          user_id: user.id,
          role: message.role,
          content: message.content,
        }));
        if (messages.length) await db("messages", "POST", messages, { ...schemaHeaders, Prefer: "resolution=ignore-duplicates,return=representation" });
        saved++;
      }
      return json({ saved });
    }

    if (req.method === "DELETE" && action === "chats") {
      const id = url.searchParams.get("id") ?? "";
      if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "A valid conversation ID is required." }, 400);
      await db(`messages?conversation_id=eq.${id}&user_id=eq.${user.id}`, "DELETE", undefined, schemaHeaders);
      await db(`conversations?id=eq.${id}&user_id=eq.${user.id}`, "DELETE", undefined, schemaHeaders);
      return json({ deleted: true });
    }


    if (req.method === "GET" && action === "providers") {
      const rows = await db(`provider_keys?user_id=eq.${user.id}&select=id,provider_id,display_name,base_url,status,created_at,updated_at&order=created_at.desc`, "GET", undefined, schemaHeaders);
      return json({ providers: rows });
    }

    if (req.method === "POST" && action === "providers") {
      const input = await req.json();
      const providerId = String(input.provider_id ?? "openai-compatible").slice(0, 80);
      const displayName = String(input.display_name ?? "").trim().slice(0, 100);
      const apiKey = String(input.api_key ?? "");
      const baseUrl = String(input.base_url ?? "").trim().replace(/\/$/, "");
      if (!displayName || apiKey.length < 8 || !/^https:\/\//i.test(baseUrl)) {
        return json({ error: "Provide a name, valid API key, and HTTPS API base URL." }, 400);
      }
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
      const upstream = await fetch(discovery.url, {
        method: "GET",
        headers: discovery.headers,
      });
      const raw = await upstream.text();
      let payload: any = {};
      try { payload = JSON.parse(raw); } catch { payload = {}; }
      if (!upstream.ok) {
        return json({ error: payload?.error?.message || payload?.message || `Provider model discovery failed (${upstream.status})` }, upstream.status);
      }
      const discovered = normalizeProviderModels(providerId, payload);
      return json({ models: discovered, count: discovered.length });
    }

    if (req.method === "GET" && action === "models") {
      const rows = await db(`models?user_id=eq.${user.id}&select=id,provider_key_id,provider_id,model_id,display_name,base_url,capabilities,is_favorite,created_at&order=created_at.desc`, "GET", undefined, schemaHeaders);
      return json({ models: rows });
    }

    if (req.method === "POST" && action === "models") {
      const input = await req.json();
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
      const input = await req.json();
      const modelId = String(input.model_id ?? "");
      const messages = Array.isArray(input.messages) ? input.messages.slice(-40) : [];
      if (!modelId || !messages.length) return json({ error: "Model and messages are required" }, 400);
      const models = await db(`models?id=eq.${encodeURIComponent(modelId)}&user_id=eq.${user.id}&select=id,model_id,base_url,provider_key_id,provider_id`, "GET", undefined, schemaHeaders);
      if (!models.length || !models[0].provider_key_id) return json({ error: "Model not found" }, 404);
      const providers = await db(`provider_keys?id=eq.${encodeURIComponent(models[0].provider_key_id)}&user_id=eq.${user.id}&select=encrypted_secret,base_url,status,provider_id`, "GET", undefined, schemaHeaders);
      if (!providers.length || providers[0].status !== "active") return json({ error: "Provider key unavailable" }, 400);
      const apiKey = await decryptSecret(providers[0].encrypted_secret);
      const baseUrl = String(providers[0].base_url ?? models[0].base_url ?? "").replace(/\/$/, "");
      if (!/^https:\/\//i.test(baseUrl)) return json({ error: "Provider URL must use HTTPS" }, 400);
      const providerId = String(providers[0].provider_id ?? models[0].provider_id ?? "");
      if (providerId === "anthropic") {
        const converted = anthropicMessages(messages);
        const upstream = await fetch(`${baseUrl}/messages`, {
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
          return json({ error: payload?.error?.message || payload?.message || `Anthropic request failed (${upstream.status})` }, upstream.status);
        }
        const content = Array.isArray(payload?.content) ? payload.content
          .filter((block: any) => block?.type === "text").map((block: any) => block.text).join("\n") : "";
        return json({ choices: [{ message: { role: "assistant", content } }], provider: "anthropic", model: payload?.model ?? models[0].model_id });
      }
      if (providerId === "cohere" || providerId === "cloudflare") {
        let request;
        try { request = getProviderChatConfig(providerId, baseUrl, apiKey, models[0].model_id, messages); }
        catch (error) { return json({ error: error instanceof Error ? error.message : "Invalid provider configuration" }, 400); }
        const upstream = await fetch(request.url, {
          method: "POST",
          headers: request.headers,
          body: JSON.stringify(request.body),
        });
        const raw = await upstream.text();
        let payload: any = {};
        try { payload = JSON.parse(raw); } catch { /* provider error response */ }
        if (!upstream.ok) {
          return json({ error: payload?.message || payload?.error?.message || payload?.errors?.[0]?.message || `${providerId} request failed (${upstream.status})` }, upstream.status);
        }
        if (providerId === "cohere") return json(normalizeCohereChat(payload, models[0].model_id));
        return new Response(raw, {
          status: upstream.status,
          headers: { ...cors, "Content-Type": upstream.headers.get("Content-Type") ?? "application/json" },
        });
      }
      const upstream = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: providerHeaders(providerId, apiKey),
        body: JSON.stringify({ model: models[0].model_id, messages, stream: false }),
      });
      const payload = await upstream.text();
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
    console.error("dehiagpt-api", message);
    return json({ error: "Request could not be completed" }, 500);
  }
});

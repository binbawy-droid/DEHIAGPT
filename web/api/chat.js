const PROVIDERS = {
  gemini: { base: "https://generativelanguage.googleapis.com/v1beta/openai/" },
  groq: { base: "https://api.groq.com/openai/v1" },
  openrouter: { base: "https://openrouter.ai/api/v1" },
  openai: { base: "https://api.openai.com/v1" },
};

function json(status, payload) {
  return { statusCode: status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body: JSON.stringify(payload) };
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (origin && host) {
    try {
      const requestOrigin = new URL(origin);
      if (requestOrigin.host !== host) return res.status(403).json({ error: "Cross-origin request rejected." });
    } catch { return res.status(403).json({ error: "Invalid request origin." }); }
  }

  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token || !process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) {
    return res.status(401).json({ error: "Sign in is required. Authentication is not configured." });
  }

  try {
    const { createClient } = await import("@supabase/supabase-js");
    const authClient = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !userData?.user?.id) return res.status(401).json({ error: "Your session is invalid or expired. Sign in again." });

    const { messages } = req.body || {};
    if (!Array.isArray(messages) || messages.length < 1 || messages.length > 20) {
      return res.status(400).json({ error: "Send between 1 and 20 conversation messages." });
    }
    let total = 0;
    const safeMessages = [];
    for (const item of messages) {
      if (!item || !["user", "assistant"].includes(item.role) || typeof item.content !== "string") {
        return res.status(400).json({ error: "Invalid message format." });
      }
      const content = item.content.trim();
      total += content.length;
      if (!content || content.length > 12000 || total > 40000) return res.status(413).json({ error: "Message content exceeds the current request limit." });
      safeMessages.push({ role: item.role, content });
    }

    const provider = (process.env.AI_PROVIDER || "gemini").toLowerCase();
    const providerConfig = PROVIDERS[provider];
    const apiKey = process.env.AI_API_KEY;
    const model = process.env.AI_MODEL;
    if (!providerConfig || !apiKey || !model) {
      return res.status(503).json({ error: "AI provider is not configured. Set AI_PROVIDER, AI_API_KEY and AI_MODEL in server environment variables." });
    }
    const base = (process.env.AI_BASE_URL || providerConfig.base).replace(/\/+$/, "");
    const upstream = await fetch(base + "/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, messages: safeMessages, temperature: 0.4, max_tokens: 1200 }),
    });
    const payload = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const message = typeof payload?.error?.message === "string" ? payload.error.message.slice(0, 400) : "The AI provider rejected the request.";
      return res.status(502).json({ error: message });
    }
    const reply = payload?.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) return res.status(502).json({ error: "The AI provider returned no text response." });
    return res.status(200).json({ reply, model });
  } catch (error) {
    console.error("DEHIAGPT chat endpoint error:", error?.message || "unknown error");
    return res.status(500).json({ error: "The AI service is temporarily unavailable." });
  }
}

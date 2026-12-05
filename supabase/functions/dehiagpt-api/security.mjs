const PROVIDER_HOSTS = Object.freeze({
  openai: ["api.openai.com"],
  anthropic: ["api.anthropic.com"],
  google: ["generativelanguage.googleapis.com"],
  groq: ["api.groq.com"],
  cerebras: ["api.cerebras.ai"],
  mistral: ["api.mistral.ai"],
  openrouter: ["openrouter.ai"],
  "github-models": ["models.github.ai"],
  cloudflare: ["api.cloudflare.com"],
  cohere: ["api.cohere.com"],
  zai: ["api.z.ai"],
  nvidia: ["integrate.api.nvidia.com"],
  huggingface: ["router.huggingface.co"],
  "ollama-cloud": ["ollama.com"],
  llm7: ["api.llm7.io"],
  llmfaucet: ["api.llmfaucet.dev"],
  aihorde: ["oai.aihorde.net"],
  siliconflow: ["api.siliconflow.com"],
});

export function validateProviderUrl(providerId, rawUrl, allowQuery = false) {
  let url;
  try { url = new URL(String(rawUrl)); } catch { throw new Error("INVALID_PROVIDER_URL"); }
  const allowedHosts = PROVIDER_HOSTS[providerId];
  if (!allowedHosts || url.protocol !== "https:" || !allowedHosts.includes(url.hostname.toLowerCase())
      || (url.port && url.port !== "443") || url.username || url.password || (!allowQuery && url.search) || url.hash) {
    throw new Error("PROVIDER_HOST_NOT_ALLOWED");
  }
  return url;
}

export async function providerFetch(providerId, target, init = {}, timeoutMs = 25_000) {
  const url = validateProviderUrl(providerId, target, true);
  return await fetch(url, {
    ...init,
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs),
  });
}

export async function readJsonBody(request, maxBytes = 128 * 1024) {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > maxBytes) throw new Error("REQUEST_TOO_LARGE");
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > maxBytes) throw new Error("REQUEST_TOO_LARGE");
  try { return JSON.parse(raw); } catch { throw new Error("INVALID_JSON"); }
}

export function validateChatMessages(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 40) {
    throw new Error("INVALID_MESSAGES");
  }
  let total = 0;
  const messages = value.map((item) => {
    if (!item || !["system", "user", "assistant"].includes(item.role) || typeof item.content !== "string") {
      throw new Error("INVALID_MESSAGES");
    }
    total += new TextEncoder().encode(item.content).byteLength;
    if (item.content.length > 24_000 || total > 96 * 1024) throw new Error("REQUEST_TOO_LARGE");
    return { role: item.role, content: item.content };
  });
  return messages;
}

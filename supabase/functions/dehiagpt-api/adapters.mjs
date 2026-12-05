const bearer = (apiKey) => ({ Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" });

function cloudflareAccountId(baseUrl) {
  const match = String(baseUrl).match(/^https:\/\/api\.cloudflare\.com\/client\/v4\/accounts\/([a-f0-9]{32})\/ai\/v1$/i);
  if (!match) throw new Error("Cloudflare base URL must be https://api.cloudflare.com/client/v4/accounts/<32-character-account-id>/ai/v1");
  return match[1];
}

export function getProviderDiscoveryConfig(providerId, baseUrl, apiKey) {
  if (providerId === "cohere") {
    return { url: `${baseUrl.replace(/\/$/, "")}/v1/models?endpoint=chat&page_size=100`, headers: bearer(apiKey) };
  }
  if (providerId === "cloudflare") {
    const accountId = cloudflareAccountId(baseUrl);
    return {
      url: `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/models/search?per_page=100&hide_experimental=true`,
      headers: bearer(apiKey),
    };
  }
  return { url: `${baseUrl.replace(/\/$/, "")}/models`, headers: bearer(apiKey) };
}

export function normalizeProviderModels(providerId, payload) {
  if (providerId === "cohere") {
    return (Array.isArray(payload?.models) ? payload.models : [])
      .filter((item) => !item?.is_deprecated && (!Array.isArray(item?.endpoints) || item.endpoints.includes("chat")))
      .map((item) => {
        const id = String(item?.name ?? "").trim();
        return id ? { model_id: id, display_name: id, owned_by: "cohere" } : null;
      }).filter(Boolean);
  }
  if (providerId === "cloudflare") {
    const rows = Array.isArray(payload?.result) ? payload.result : [];
    return rows.filter((item) => {
      const task = String(item?.task?.name ?? item?.task ?? "").toLowerCase();
      return !task || task.includes("text generation") || task.includes("conversational") || task.includes("chat");
    }).map((item) => {
      const id = String(item?.name ?? item?.id ?? "").trim();
      return id ? { model_id: id, display_name: String(item?.description ?? id), owned_by: item?.source ?? "cloudflare" } : null;
    }).filter(Boolean);
  }
  const source = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.models) ? payload.models : [];
  return source.map((item) => {
    const id = String(item?.id ?? item?.name ?? "").trim();
    return id ? { model_id: id, display_name: String(item?.display_name ?? item?.name ?? id), owned_by: item?.owned_by ?? null } : null;
  }).filter(Boolean);
}

export function getProviderChatConfig(providerId, baseUrl, apiKey, model, messages) {
  const root = baseUrl.replace(/\/$/, "");
  if (providerId === "cohere") {
    return {
      url: `${root}/v2/chat`,
      headers: bearer(apiKey),
      body: { model, messages: messages.slice(-40).map((message) => ({ role: message.role, content: String(message.content ?? "") })), max_tokens: 2048, stream: false },
    };
  }
  if (providerId === "cloudflare") {
    cloudflareAccountId(root);
    return {
      url: `${root}/chat/completions`,
      headers: { ...bearer(apiKey), "cf-aig-gateway-id": "default" },
      body: { model, messages: messages.slice(-40), stream: false },
    };
  }
  throw new Error("Unsupported native provider adapter");
}

export function normalizeCohereChat(payload, requestedModel) {
  const content = payload?.message?.content;
  const text = Array.isArray(content)
    ? content.filter((part) => part?.type === "text").map((part) => String(part.text ?? "")).join("\n")
    : String(content ?? "");
  return {
    choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: payload?.finish_reason ?? null }],
    provider: "cohere",
    model: payload?.model ?? requestedModel,
    usage: payload?.usage ?? null,
  };
}

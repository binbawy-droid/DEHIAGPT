export const LLMFAUCET_MODELS = Object.freeze([
  { id: "free:llmfaucet:auto", provider_id: "llmfaucet-free", model_id: "auto", display_name: "Free · Auto (balanced)", base_url: "https://api.llmfaucet.dev/v1", is_free: true, capabilities: ["text"] },
  { id: "free:llmfaucet:auto:fast", provider_id: "llmfaucet-free", model_id: "auto:fast", display_name: "Free · Auto Fast", base_url: "https://api.llmfaucet.dev/v1", is_free: true, capabilities: ["text"] },
  { id: "free:llmfaucet:auto:smart", provider_id: "llmfaucet-free", model_id: "auto:smart", display_name: "Free · Auto Smart", base_url: "https://api.llmfaucet.dev/v1", is_free: true, capabilities: ["text"] },
  { id: "free:llmfaucet:auto:coding", provider_id: "llmfaucet-free", model_id: "auto:coding", display_name: "Free · Auto Coding", base_url: "https://api.llmfaucet.dev/v1", is_free: true, capabilities: ["text", "code"] },
]);

export function normalizeHordeModels(payload) {
  const data = Array.isArray(payload?.data) ? payload.data : [];
  return data.slice(0, 30).flatMap((item) => {
    const workers = Number(item?.x_horde?.workers ?? 0);
    if (typeof item?.id !== "string" || !item.id || workers < 1) return [];
    return [{
      id: "free:aihorde:" + encodeURIComponent(item.id),
      provider_id: "aihorde-free",
      model_id: item.id,
      display_name: "AI Horde · " + item.id,
      base_url: "https://oai.aihorde.net/v1",
      is_free: true,
      capabilities: ["text"],
      availability: workers + " online worker(s)",
    }];
  });
}

export function getKeylessChatConfig(providerId, modelId, messages) {
  const model = String(modelId ?? "").trim();
  if (!model || model.length > 160 || !Array.isArray(messages) || !messages.length) {
    throw new Error("INVALID_KEYLESS_CHAT");
  }
  const body = { model, messages, stream: false, max_tokens: 1024 };
  if (providerId === "llmfaucet-free") {
    return {
      provider: "llmfaucet",
      url: "https://api.llmfaucet.dev/v1/chat/completions",
      headers: { "Content-Type": "application/json" },
      body,
      timeoutMs: 45_000,
    };
  }
  if (providerId === "aihorde-free") {
    return {
      provider: "aihorde",
      url: "https://oai.aihorde.net/v1/chat/completions",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer 0000000000",
        "X-Title": "DEHIAGPT",
        "Client-Agent": "DEHIAGPT:1.0",
      },
      body,
      timeoutMs: 120_000,
    };
  }
  throw new Error("KEYLESS_PROVIDER_NOT_ALLOWED");
}

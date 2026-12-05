import test from "node:test";
import assert from "node:assert/strict";
import { getProviderDiscoveryConfig, normalizeProviderModels, getProviderChatConfig, normalizeCohereChat } from "../supabase/functions/dehiagpt-api/adapters.mjs";

test("Cohere model discovery uses the v1 models endpoint and bearer auth", () => {
  const config = getProviderDiscoveryConfig("cohere", "https://api.cohere.com", "co-key");
  assert.equal(config.url, "https://api.cohere.com/v1/models?endpoint=chat&page_size=100");
  assert.equal(config.headers.Authorization, "Bearer co-key");
});

test("Cohere model list excludes deprecated and non-chat models", () => {
  const models = normalizeProviderModels("cohere", { models: [
    { name: "command-a-03-2025", endpoints: ["chat"] },
    { name: "embed-v4.0", endpoints: ["embed"] },
    { name: "old-model", endpoints: ["chat"], is_deprecated: true }
  ] });
  assert.deepEqual(models.map((model) => model.model_id), ["command-a-03-2025"]);
});

test("Cohere chat request and response are normalized to the app contract", () => {
  const request = getProviderChatConfig("cohere", "https://api.cohere.com", "secret", "command-a-03-2025", [
    { role: "user", content: "Hello" }
  ]);
  assert.equal(request.url, "https://api.cohere.com/v2/chat");
  assert.equal(request.body.messages[0].content, "Hello");
  const response = normalizeCohereChat({ model: "command-a-03-2025", message: { content: [{ type: "text", text: "Hi" }] } }, "fallback");
  assert.equal(response.choices[0].message.content, "Hi");
});

test("Cloudflare discovery validates account-scoped URL and uses model search", () => {
  const account = "0123456789abcdef0123456789abcdef";
  const base = `https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1`;
  const config = getProviderDiscoveryConfig("cloudflare", base, "cf-token");
  assert.equal(config.url, `https://api.cloudflare.com/client/v4/accounts/${account}/ai/models/search?per_page=100&hide_experimental=true`);
  assert.equal(config.headers.Authorization, "Bearer cf-token");
  assert.throws(() => getProviderDiscoveryConfig("cloudflare", "https://example.com/v1", "x"), /Cloudflare base URL/);
});

test("Cloudflare model search maps model names into model IDs", () => {
  const models = normalizeProviderModels("cloudflare", { result: [
    { name: "@cf/meta/llama-3.1-8b-instruct", task: { name: "Text Generation" } },
    { name: "@cf/baai/bge-large-en-v1.5", task: { name: "Text Embeddings" } }
  ] });
  assert.equal(models[0].model_id, "@cf/meta/llama-3.1-8b-instruct");
  assert.equal(models.length, 1);
});

test("Cloudflare chat uses OpenAI-compatible route and gateway header", () => {
  const account = "0123456789abcdef0123456789abcdef";
  const base = `https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1`;
  const request = getProviderChatConfig("cloudflare", base, "cf-token", "@cf/meta/llama-3.1-8b-instruct", [
    { role: "user", content: "Hello" }
  ]);
  assert.equal(request.url, `${base}/chat/completions`);
  assert.equal(request.headers["cf-aig-gateway-id"], "default");
  assert.equal(request.body.model, "@cf/meta/llama-3.1-8b-instruct");
});

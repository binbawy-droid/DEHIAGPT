import test from "node:test";
import assert from "node:assert/strict";
import { LLMFAUCET_MODELS, normalizeHordeModels, getKeylessChatConfig } from "../supabase/functions/dehiagpt-api/free-models.mjs";

test("provides useful keyless LLMFaucet selectors without an API key", () => {
  assert.deepEqual(LLMFAUCET_MODELS.map((model) => model.model_id), [
    "auto", "auto:fast", "auto:smart", "auto:coding"
  ]);
  assert.ok(LLMFAUCET_MODELS.every((model) => model.is_free && model.provider_id === "llmfaucet-free"));
});

test("AI Horde discovery includes only models with online workers", () => {
  const models = normalizeHordeModels({ data: [
    { id: "Qwen-Chat", x_horde: { workers: 3 } },
    { id: "Offline-Model", x_horde: { workers: 0 } },
    { id: "", x_horde: { workers: 4 } },
  ] });
  assert.equal(models.length, 1);
  assert.equal(models[0].model_id, "Qwen-Chat");
  assert.equal(models[0].availability, "3 online worker(s)");
});

test("keyless LLMFaucet route sends no authorization header", () => {
  const config = getKeylessChatConfig("llmfaucet-free", "auto:coding", [{ role: "user", content: "hello" }]);
  assert.equal(config.url, "https://api.llmfaucet.dev/v1/chat/completions");
  assert.equal(config.headers.Authorization, undefined);
  assert.equal(config.body.max_tokens, 1024);
});

test("AI Horde uses the published anonymous key, never a user secret", () => {
  const config = getKeylessChatConfig("aihorde-free", "Qwen-Chat", [{ role: "user", content: "hello" }]);
  assert.equal(config.url, "https://oai.aihorde.net/v1/chat/completions");
  assert.equal(config.headers.Authorization, "Bearer 0000000000");
  assert.equal(config.timeoutMs, 120000);
});

test("rejects arbitrary keyless providers and invalid model inputs", () => {
  assert.throws(() => getKeylessChatConfig("custom", "auto", [{ role: "user", content: "hi" }]));
  assert.throws(() => getKeylessChatConfig("llmfaucet-free", "", [{ role: "user", content: "hi" }]));
});

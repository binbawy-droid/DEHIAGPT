import test from "node:test";
import assert from "node:assert/strict";
import { validateProviderUrl, validateChatMessages, readJsonBody } from "../supabase/functions/dehiagpt-api/security.mjs";

test("accepts the registered HTTPS provider host", () => {
  assert.equal(validateProviderUrl("openai", "https://api.openai.com/v1").hostname, "api.openai.com");
  assert.equal(validateProviderUrl("cloudflare", "https://api.cloudflare.com/client/v4/accounts/0123456789abcdef0123456789abcdef/ai/models/search?per_page=100", true).search, "?per_page=100");
});

test("rejects custom, private, credentialed and non-HTTPS targets", () => {
  for (const url of [
    "http://api.openai.com/v1",
    "https://127.0.0.1/v1",
    "https://user:pass@api.openai.com/v1",
    "https://attacker.example/v1",
    "https://api.openai.com:8443/v1",
    "https://api.openai.com/v1?redirect=https://attacker.example",
  ]) assert.throws(() => validateProviderUrl("openai", url));
  assert.throws(() => validateProviderUrl("custom", "https://example.com/v1"));
});

test("validates chat roles, message count and aggregate size", () => {
  assert.deepEqual(validateChatMessages([{ role: "user", content: "hello" }]), [{ role: "user", content: "hello" }]);
  assert.throws(() => validateChatMessages([{ role: "tool", content: "x" }]));
  assert.throws(() => validateChatMessages(Array.from({ length: 41 }, () => ({ role: "user", content: "x" }))));
  assert.throws(() => validateChatMessages([{ role: "user", content: "x".repeat(24_001) }]));
});

test("rejects oversized and malformed JSON bodies", async () => {
  const oversized = new Request("https://local.test", { method: "POST", body: "x".repeat(1025) });
  await assert.rejects(() => readJsonBody(oversized, 1024), /REQUEST_TOO_LARGE/);
  const malformed = new Request("https://local.test", { method: "POST", body: "{" });
  await assert.rejects(() => readJsonBody(malformed), /INVALID_JSON/);
});


test("allows only the fixed public keyless model hosts", () => {
  assert.equal(validateProviderUrl("llmfaucet", "https://api.llmfaucet.dev/v1").hostname, "api.llmfaucet.dev");
  assert.equal(validateProviderUrl("aihorde", "https://oai.aihorde.net/v1/models").hostname, "oai.aihorde.net");
  assert.throws(() => validateProviderUrl("llmfaucet", "https://attacker.example/v1"));
  assert.throws(() => validateProviderUrl("aihorde", "http://oai.aihorde.net/v1"));
});

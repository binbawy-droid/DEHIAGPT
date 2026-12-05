import test from "node:test";
import assert from "node:assert/strict";
import { PROVIDER_CATALOG, GATEWAY_ENABLED_PROVIDER_IDS } from "../web/src/providerCatalog.js";
import { validateProviderUrl } from "../supabase/functions/dehiagpt-api/security.mjs";

test("every configured provider has valid key-management metadata", () => {
  assert.ok(PROVIDER_CATALOG.length >= 25);
  const ids = new Set();
  for (const provider of PROVIDER_CATALOG) {
    assert.ok(provider.id && provider.name && provider.mode, "provider identity is required");
    assert.ok(!ids.has(provider.id), "provider IDs must be unique: " + provider.id);
    ids.add(provider.id);
    if (provider.keyUrl) assert.equal(new URL(provider.keyUrl).protocol, "https:");
  }
});

test("every enabled key form maps to an approved gateway host", () => {
  for (const id of GATEWAY_ENABLED_PROVIDER_IDS) {
    const provider = PROVIDER_CATALOG.find(item => item.id === id);
    assert.ok(provider, "missing catalogue entry: " + id);
    assert.ok(provider.baseUrl, "missing default API URL: " + id);
    assert.equal(validateProviderUrl(id, provider.baseUrl).protocol, "https:");
  }
});

test("providers without implemented gateway support stay out of the enabled list", () => {
  for (const provider of PROVIDER_CATALOG.filter(item => item.mode === "adapter-required")) {
    assert.ok(!GATEWAY_ENABLED_PROVIDER_IDS.includes(provider.id), provider.id + " must not be enabled prematurely");
  }
});

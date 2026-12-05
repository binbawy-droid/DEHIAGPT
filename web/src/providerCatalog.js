// DEHIAGPT-owned provider metadata. Signup links are references for key setup; they do not imply adapter support.
// "openai-compatible" means the current hosted gateway can attempt the standard
// /models and /chat/completions routes. "adapter-required" is visible but not
// enabled until a native protocol/authentication adapter is implemented and tested.

export const PROVIDER_CATALOG = [
  { id: "openai", name: "OpenAI", mode: "openai-compatible", baseUrl: "https://api.openai.com/v1", note: "OpenAI API; OpenAI-compatible chat and model discovery", keyUrl: "https://platform.openai.com/api-keys" },
  { id: "anthropic", name: "Anthropic Claude", mode: "native", baseUrl: "https://api.anthropic.com/v1", note: "Native Anthropic Messages API adapter", keyUrl: "https://console.anthropic.com/settings/keys" },
  { id: "google", name: "Google Gemini", mode: "openai-compatible", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", note: "Gemini OpenAI-compatible endpoint", keyUrl: "https://aistudio.google.com/apikey" },
  { id: "groq", name: "Groq", mode: "openai-compatible", baseUrl: "https://api.groq.com/openai/v1", note: "OpenAI-compatible", keyUrl: "https://console.groq.com/keys" },
  { id: "cerebras", name: "Cerebras", mode: "openai-compatible", baseUrl: "https://api.cerebras.ai/v1", note: "OpenAI-compatible", keyUrl: "https://cloud.cerebras.ai" },
  { id: "mistral", name: "Mistral", mode: "openai-compatible", baseUrl: "https://api.mistral.ai/v1", note: "OpenAI-compatible", keyUrl: "https://console.mistral.ai/api-keys/" },
  { id: "openrouter", name: "OpenRouter", mode: "openai-compatible", baseUrl: "https://openrouter.ai/api/v1", note: "OpenAI-compatible", keyUrl: "https://openrouter.ai/keys" },
  { id: "github-models", name: "GitHub Models", mode: "openai-compatible", baseUrl: "https://models.github.ai/inference", note: "OpenAI-compatible", keyUrl: "https://github.com/marketplace/models" },
  { id: "cloudflare", name: "Cloudflare Workers AI", mode: "native", baseUrl: "https://api.cloudflare.com/client/v4/accounts/YOUR_ACCOUNT_ID/ai/v1", note: "Enter your 32-character Cloudflare Account ID in the URL and use a Workers AI API token. Model discovery uses Cloudflare AI Models Search.", keyUrl: "https://dash.cloudflare.com" },
  { id: "cohere", name: "Cohere", mode: "native", baseUrl: "https://api.cohere.com", note: "Native Cohere v2 Chat API and v1 model discovery.", keyUrl: "https://dashboard.cohere.com/api-keys" },
  { id: "zai", name: "Z.ai (Zhipu)", mode: "openai-compatible", baseUrl: "https://api.z.ai/api/paas/v4", note: "OpenAI-compatible; confirm region-specific endpoint", keyUrl: "https://z.ai/manage-apikey/apikey-list" },
  { id: "nvidia", name: "NVIDIA NIM", mode: "openai-compatible", baseUrl: "https://integrate.api.nvidia.com/v1", note: "OpenAI-compatible", keyUrl: "https://build.nvidia.com/settings/api-keys" },
  { id: "huggingface", name: "Hugging Face Router", mode: "openai-compatible", baseUrl: "https://router.huggingface.co/v1", note: "OpenAI-compatible router endpoint", keyUrl: "https://huggingface.co/settings/tokens" },
  { id: "ollama-cloud", name: "Ollama Cloud", mode: "openai-compatible", baseUrl: "https://ollama.com/v1", note: "Cloud endpoint; local Ollama is not used", keyUrl: "https://ollama.com/settings/keys" },
  { id: "kilo", name: "Kilo Gateway", mode: "adapter-required", baseUrl: "", note: "Gateway-specific route and anonymous/key rules", keyUrl: "https://app.kilo.ai" },
  { id: "pollinations", name: "Pollinations", mode: "adapter-required", baseUrl: "", note: "Provider-specific key validation and routing required", keyUrl: "https://enter.pollinations.ai" },
  { id: "llm7", name: "LLM7", mode: "openai-compatible", baseUrl: "https://api.llm7.io/v1", note: "OpenAI-compatible; free-tier limits apply", keyUrl: "https://llm7.io" },
  { id: "ovh", name: "OVHcloud AI Endpoints", mode: "openai-compatible", baseUrl: "", note: "Region/project-specific endpoint; enter the endpoint from your account", keyUrl: "https://endpoints.ai.cloud.ovh.net" },
  { id: "opencode", name: "OpenCode Zen", mode: "openai-compatible", baseUrl: "", note: "Account and model entitlement restrictions may apply", keyUrl: "https://opencode.ai/auth" },
  { id: "llmfaucet", name: "LLMFaucet (Free gateway)", mode: "keyless", baseUrl: "https://api.llmfaucet.dev/v1", note: "Available in Free Models without a user API key; public capacity and rate limits apply." },
  { id: "aihorde", name: "AI Horde", mode: "keyless", baseUrl: "https://oai.aihorde.net/v1", note: "Available in Free Models with anonymous low-priority access; no user API key required." },
  { id: "nararouter", name: "NaraRouter", mode: "openai-compatible", baseUrl: "", note: "Enter the API base URL from your account", keyUrl: "https://router.bynara.id" },
  { id: "aion", name: "Aion Labs", mode: "openai-compatible", baseUrl: "", note: "Enter the API base URL from your account", keyUrl: "https://www.aionlabs.ai" },
  { id: "requesty", name: "Requesty", mode: "openai-compatible", baseUrl: "", note: "Enter the API base URL from your account", keyUrl: "https://www.requesty.ai" },
  { id: "navyai", name: "NavyAI", mode: "openai-compatible", baseUrl: "", note: "Enter the API base URL from your account", keyUrl: "https://api.navy" },
  { id: "agnes", name: "Agnes AI", mode: "openai-compatible", baseUrl: "", note: "Enter the API base URL from your account", keyUrl: "https://platform.agnes-ai.com" },
  { id: "reka", name: "Reka", mode: "openai-compatible", baseUrl: "", note: "Availability and billing depend on account eligibility", keyUrl: "https://platform.reka.ai" },
  { id: "siliconflow", name: "SiliconFlow", mode: "openai-compatible", baseUrl: "https://api.siliconflow.com/v1", note: "OpenAI-compatible; some media routes need separate adapters", keyUrl: "https://siliconflow.com" },
  { id: "routeway", name: "Routeway", mode: "openai-compatible", baseUrl: "", note: "Enter the API base URL from your account", keyUrl: "https://routeway.ai" },
  { id: "bazaarlink", name: "BazaarLink", mode: "openai-compatible", baseUrl: "", note: "Enter the API base URL from your account", keyUrl: "https://bazaarlink.ai" },
  { id: "ainative", name: "AINative Studio", mode: "openai-compatible", baseUrl: "", note: "Enter the API base URL from your account", keyUrl: "https://ainative.studio" },
  { id: "custom", name: "Custom OpenAI-compatible endpoint", mode: "openai-compatible", baseUrl: "", note: "Any HTTPS endpoint implementing /models and /chat/completions" }
];

export const PROVIDER_BY_ID = Object.fromEntries(PROVIDER_CATALOG.map((provider) => [provider.id, provider]));

export const GATEWAY_ENABLED_PROVIDER_IDS = Object.freeze([
  "openai", "anthropic", "google", "groq", "cerebras", "mistral", "openrouter",
  "github-models", "cloudflare", "cohere", "zai", "nvidia", "huggingface",
  "ollama-cloud", "llm7", "siliconflow"
]);

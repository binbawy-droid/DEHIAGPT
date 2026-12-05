// Provider catalogue inspired by public provider ecosystems such as FreeLLMAPI.
// This is DEHIAGPT-owned metadata, not copied provider implementation code.
// "openai-compatible" means the current hosted gateway can attempt the standard
// /models and /chat/completions routes. "adapter-required" is visible but not
// enabled until a native protocol/authentication adapter is implemented and tested.

export const PROVIDER_CATALOG = [
  { id: "openai", name: "OpenAI", mode: "openai-compatible", baseUrl: "https://api.openai.com/v1", note: "OpenAI API; OpenAI-compatible chat and model discovery" },
  { id: "anthropic", name: "Anthropic Claude", mode: "native", baseUrl: "https://api.anthropic.com/v1", note: "Native Anthropic Messages API adapter" },
  { id: "google", name: "Google Gemini", mode: "openai-compatible", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", note: "Gemini OpenAI-compatible endpoint" },
  { id: "groq", name: "Groq", mode: "openai-compatible", baseUrl: "https://api.groq.com/openai/v1", note: "OpenAI-compatible" },
  { id: "cerebras", name: "Cerebras", mode: "openai-compatible", baseUrl: "https://api.cerebras.ai/v1", note: "OpenAI-compatible" },
  { id: "mistral", name: "Mistral", mode: "openai-compatible", baseUrl: "https://api.mistral.ai/v1", note: "OpenAI-compatible" },
  { id: "openrouter", name: "OpenRouter", mode: "openai-compatible", baseUrl: "https://openrouter.ai/api/v1", note: "OpenAI-compatible" },
  { id: "github-models", name: "GitHub Models", mode: "openai-compatible", baseUrl: "https://models.github.ai/inference", note: "OpenAI-compatible" },
  { id: "cloudflare", name: "Cloudflare Workers AI", mode: "native", baseUrl: "https://api.cloudflare.com/client/v4/accounts/YOUR_ACCOUNT_ID/ai/v1", note: "Enter your 32-character Cloudflare Account ID in the URL and use a Workers AI API token. Model discovery uses Cloudflare AI Models Search." },
  { id: "cohere", name: "Cohere", mode: "native", baseUrl: "https://api.cohere.com", note: "Native Cohere v2 Chat API and v1 model discovery." },
  { id: "zai", name: "Z.ai (Zhipu)", mode: "openai-compatible", baseUrl: "https://api.z.ai/api/paas/v4", note: "OpenAI-compatible; confirm region-specific endpoint" },
  { id: "nvidia", name: "NVIDIA NIM", mode: "openai-compatible", baseUrl: "https://integrate.api.nvidia.com/v1", note: "OpenAI-compatible" },
  { id: "huggingface", name: "Hugging Face Router", mode: "openai-compatible", baseUrl: "https://router.huggingface.co/v1", note: "OpenAI-compatible router endpoint" },
  { id: "ollama-cloud", name: "Ollama Cloud", mode: "openai-compatible", baseUrl: "https://ollama.com/v1", note: "Cloud endpoint; local Ollama is not used" },
  { id: "kilo", name: "Kilo Gateway", mode: "adapter-required", baseUrl: "", note: "Gateway-specific route and anonymous/key rules" },
  { id: "pollinations", name: "Pollinations", mode: "adapter-required", baseUrl: "", note: "Provider-specific key validation and routing required" },
  { id: "llm7", name: "LLM7", mode: "openai-compatible", baseUrl: "https://api.llm7.io/v1", note: "OpenAI-compatible; free-tier limits apply" },
  { id: "ovh", name: "OVHcloud AI Endpoints", mode: "openai-compatible", baseUrl: "", note: "Region/project-specific endpoint; enter the endpoint from your account" },
  { id: "opencode", name: "OpenCode Zen", mode: "openai-compatible", baseUrl: "", note: "Account and model entitlement restrictions may apply" },
  { id: "aihorde", name: "AI Horde", mode: "adapter-required", baseUrl: "", note: "Native asynchronous job protocol required" },
  { id: "nararouter", name: "NaraRouter", mode: "openai-compatible", baseUrl: "", note: "Enter the API base URL from your account" },
  { id: "aion", name: "Aion Labs", mode: "openai-compatible", baseUrl: "", note: "Enter the API base URL from your account" },
  { id: "requesty", name: "Requesty", mode: "openai-compatible", baseUrl: "", note: "Enter the API base URL from your account" },
  { id: "navyai", name: "NavyAI", mode: "openai-compatible", baseUrl: "", note: "Enter the API base URL from your account" },
  { id: "agnes", name: "Agnes AI", mode: "openai-compatible", baseUrl: "", note: "Enter the API base URL from your account" },
  { id: "reka", name: "Reka", mode: "openai-compatible", baseUrl: "", note: "Availability and billing depend on account eligibility" },
  { id: "siliconflow", name: "SiliconFlow", mode: "openai-compatible", baseUrl: "https://api.siliconflow.com/v1", note: "OpenAI-compatible; some media routes need separate adapters" },
  { id: "routeway", name: "Routeway", mode: "openai-compatible", baseUrl: "", note: "Enter the API base URL from your account" },
  { id: "bazaarlink", name: "BazaarLink", mode: "openai-compatible", baseUrl: "", note: "Enter the API base URL from your account" },
  { id: "ainative", name: "AINative Studio", mode: "openai-compatible", baseUrl: "", note: "Enter the API base URL from your account" },
  { id: "custom", name: "Custom OpenAI-compatible endpoint", mode: "openai-compatible", baseUrl: "", note: "Any HTTPS endpoint implementing /models and /chat/completions" }
];

export const PROVIDER_BY_ID = Object.fromEntries(PROVIDER_CATALOG.map((provider) => [provider.id, provider]));

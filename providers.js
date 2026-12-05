const PROVIDERS = {
  openai: { name: "OpenAI", baseUrl: "https://api.openai.com/v1", keyPrefix: "sk-", compatible: true, models: [
    { id: "gpt-4o", name: "GPT-4o" }, { id: "gpt-4o-mini", name: "GPT-4o Mini" }, { id: "o1-preview", name: "o1 Preview" }
  ] },
  anthropic: { name: "Anthropic", baseUrl: "https://api.anthropic.com/v1", keyPrefix: "sk-ant-", compatible: false, models: [
    { id: "claude-3-5-sonnet-latest", name: "Claude 3.5 Sonnet" }, { id: "claude-3-5-haiku-latest", name: "Claude 3.5 Haiku" }
  ] },
  google: { name: "Google AI (Gemini)", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", keyPrefix: "AIza", compatible: true, models: [
    { id: "gemini-2.5-flash", name: "Gemini 2.5 Flash" }, { id: "gemini-2.0-flash", name: "Gemini 2.0 Flash" }
  ] },
  groq: { name: "Groq", baseUrl: "https://api.groq.com/openai/v1", keyPrefix: "gsk_", compatible: true, models: [
    { id: "llama-3.3-70b-versatile", name: "Llama 3.3 70B" }, { id: "mixtral-8x7b-32768", name: "Mixtral 8x7b" }
  ] },
  openrouter: { name: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", keyPrefix: "sk-or-", compatible: true, models: [
    { id: "openrouter/auto", name: "OpenRouter Auto" }, { id: "anthropic/claude-3.5-sonnet", name: "Claude 3.5 via OpenRouter" }
  ] },
  freellmapi: { name: "FreeLLMAPI Router", baseUrl: "http://127.0.0.1:31415/v1", keyPrefix: "", compatible: true, models: [] }
};
module.exports = { PROVIDERS };

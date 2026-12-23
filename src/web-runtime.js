import { callDehiaApi, cloudConfigured, supabase } from "./cloud.js";

if (typeof window !== "undefined" && !window.cyberspace) {
  const storage = {
    get(key, fallback) { try { const value = localStorage.getItem("dehiagpt:" + key); return value ? JSON.parse(value) : fallback; } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem("dehiagpt:" + key, JSON.stringify(value)); } catch {} },
  };
  const listeners = { chunk: [], info: [], done: [], error: [], pluginStart: [], pluginEnd: [], history: [], workspace: [], studio: [], bot: [] };
  const on = (name, fn) => { listeners[name].push(fn); return () => { listeners[name] = listeners[name].filter(item => item !== fn); }; };
  const emit = (name, value) => listeners[name].forEach(fn => { try { fn(value); } catch {} });
  const api = async (action, options) => callDehiaApi(action, options);
  const getProviderRows = async () => (await api("providers")).providers || [];
  const getModelRows = async () => (await api("models")).models || [];
  const runtime = {
    async status() {
      let configured = false;
      if (cloudConfigured) { try { configured = (await getProviderRows()).length > 0; } catch {} }
      return { apiUrl: "Supabase cloud gateway", keyConfigured: configured, cloudConfigured };
    },
    async listProjects() { return ["Cloud workspace"]; },
    async createProject(name) { return String(name || "Cloud workspace").trim().slice(0, 60) || "Cloud workspace"; },
    async listFiles() { return []; },
    async readFile() { throw new Error("The browser workspace does not expose local filesystem access. Use the DEHIAGPT Windows desktop app."); },
    async writeFile() { throw new Error("Local file editing is available in the DEHIAGPT Windows desktop app."); },
    async createWorkspaceItem() { throw new Error("Create project files in the DEHIAGPT Windows desktop app."); },
    async deleteWorkspaceFile() { throw new Error("File deletion is available in the DEHIAGPT Windows desktop app."); },
    async inspectGit() { throw new Error("Git controls require the DEHIAGPT Windows desktop app."); },
    async readGitDiff() { throw new Error("Git controls require the DEHIAGPT Windows desktop app."); },
    async commitGit() { throw new Error("Git controls require the DEHIAGPT Windows desktop app."); },
    async loadChats() {
      if (!cloudConfigured) return storage.get("chats:guest", []);
      try {
        const result = await api("chats");
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user?.id) storage.set("chats:" + session.user.id, result.chats || []);
        return result.chats || [];
      } catch {
        const { data: { session } } = await (await import("./cloud.js")).supabase.auth.getSession();
        return session?.user?.id ? storage.get("chats:" + session.user.id, []) : [];
      }
    },
    async saveChats(chats) {
      if (!cloudConfigured) { storage.set("chats:guest", chats); return true; }
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user?.id) { storage.set("chats:guest", chats); return true; }
      storage.set("chats:" + session.user.id, chats);
      await api("chats", { method: "POST", body: { chats } });
      return true;
    },
    async listProviders() {
      if (!cloudConfigured) return [];
      const [providers, models] = await Promise.all([getProviderRows(), getModelRows()]);
      return providers.map(row => ({
        id: row.provider_id, name: row.display_name, configured: row.status === "active",
        cloudId: row.id, baseUrl: row.base_url,
        models: models.filter(model => model.provider_key_id === row.id).map(model => ({ id: model.id, name: model.display_name, providerModelId: model.model_id })),
      }));
    },
    async getConfiguredKeys() {
      const result = {};
      if (!cloudConfigured) return result;
      (await getProviderRows()).forEach(row => { if (row.status === "active") result[row.provider_id] = true; });
      return result;
    },
    async saveProvider(input) {
      const created = await api("providers", { method: "POST", body: {
        provider_id: input.id, display_name: input.name, api_key: input.apiKey, base_url: input.baseUrl,
      } });
      const provider = created.provider;
      const found = await api("discover_models", { query: { provider_key_id: provider.id } });
      const saved = [];
      for (const model of (found.models || []).slice(0, 100)) {
        const result = await api("models", { method: "POST", body: { provider_key_id: provider.id, model_id: model.model_id, display_name: model.display_name } });
        if (result.model) saved.push({ id: result.model.id, name: result.model.display_name });
      }
      return { id: provider.provider_id, name: provider.display_name, models: saved };
    },
    async saveKey(providerId, apiKey) {
      if (providerId !== "google") throw new Error("Browser cloud key storage currently supports model providers only. Plugin keys remain in the Windows desktop secure store.");
      const name = "Google AI (Gemini)";
      const baseUrl = "https://generativelanguage.googleapis.com/v1beta/openai";
      return this.saveProvider({ id: providerId, name, baseUrl, apiKey });
    },
    async testProvider(providerId) {
      const provider = (await getProviderRows()).find(row => row.provider_id === providerId || row.id === providerId);
      if (!provider) throw new Error("Provider not found.");
      const found = await api("discover_models", { query: { provider_key_id: provider.id } });
      return { modelCount: (found.models || []).length };
    },
    async deleteProvider(providerId) {
      const provider = (await getProviderRows()).find(row => row.id === providerId || row.provider_id === providerId);
      if (!provider) return true;
      await api("providers", { method: "DELETE", query: { id: provider.id } });
      return true;
    },
    async detectEnvironment() { return { platform: "web", python: null, ollama: null, agents: {} }; },
    async loadBotLibrary() { return storage.get("bot-library", []); },
    async saveBotLibrary(items) { storage.set("bot-library", items); return items; },
    async startBot() { throw new Error("The Bot Runner requires the DEHIAGPT Windows desktop app."); },
    async stopBot() { return { stopped: false, message: "No browser process is running." }; },
    async getCodingAgents() { return {}; },
    async installCodingAgent() { throw new Error("Install coding agents from the DEHIAGPT Windows desktop app."); },
    async openFiles() { throw new Error("File attachments are supported in the Windows desktop app. Paste code into chat in the browser."); },
    async openPdf() { return []; },
    async ingestPdf() { return { ok: false, message: "PDF ingestion is available in the Windows desktop app." }; },
    async generate3DSite() { throw new Error("The 3D Website Studio requires the desktop app."); },
    async sendChat(payload) {
      try {
        emit("info", { routedVia: "Supabase cloud · " + payload.providerId });
        const result = await api("chat", { method: "POST", body: { model_id: payload.model, messages: payload.messages } });
        const answer = result?.choices?.[0]?.message?.content || "";
        if (!answer) throw new Error("The selected model returned an empty response.");
        emit("chunk", answer);
        emit("done");
      } catch (error) { emit("error", error.message || String(error)); }
    },
    onChunk: fn => on("chunk", fn),
    onInfo: fn => on("info", fn),
    onPluginStart: fn => on("pluginStart", fn),
    onPluginEnd: fn => on("pluginEnd", fn),
    onHistory: fn => on("history", fn),
    onDone: fn => on("done", fn),
    onError: fn => on("error", fn),
    onWorkspaceRefresh: fn => on("workspace", fn),
    onStudioStatus: fn => on("studio", fn),
    onBotLog: fn => on("bot", fn),
  };
  window.cyberspace = runtime;
  window.ai = { getConfiguredKeys: () => runtime.getConfiguredKeys(), saveKey: (provider, key) => runtime.saveKey(provider, key) };
}

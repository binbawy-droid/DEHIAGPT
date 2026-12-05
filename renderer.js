const $ = id => document.getElementById(id);
let activeProject = "NewProject";
let messages = [];
let chats = [];
let activeChatId = null;
let currentFile = null;
let busy = false;

function setStatus(text) { $("statusText").textContent = text; }
function renderMessages() {
  const host = $("messages");
  host.innerHTML = "";
  if (!messages.length) {
    host.innerHTML = '<div class="welcome"><div class="welcome-icon">⌘</div><h2>What are we building?</h2><p>Plan, code, debug, test, and manage files inside your active project.</p><div class="capabilities"><span>Planning</span><span>Coding</span><span>Debugging</span><span>Testing</span></div></div>';
    return;
  }
  for (const item of messages) {
    if (item.role === "system" || item.role === "tool") continue;
    const row = document.createElement("article");
    row.className = "message " + item.role;
    const role = document.createElement("div");
    role.className = "role";
    role.textContent = item.role === "user" ? "YOU" : "CYBERSPACE AI";
    const body = document.createElement("div");
    body.className = "body";
    body.textContent = item.content || "";
    row.append(role, body);
    host.appendChild(row);
  }
  host.scrollTop = host.scrollHeight;
}
async function saveChats() {
  const index = chats.findIndex(x => x.id === activeChatId);
  const entry = { id: activeChatId, title: messages.find(x => x.role === "user")?.content?.slice(0, 42) || "New chat", messages };
  if (index >= 0) chats[index] = entry; else if (activeChatId) chats.unshift(entry);
  chats = chats.slice(0, 40);
  renderHistory();
  try { await window.cyberspace.saveChats(chats); }
  catch (error) { setStatus("Chat history save failed: " + error.message); }
}
function renderHistory() {
  const host = $("chatHistory");
  host.innerHTML = "";
  chats.forEach(chat => {
    const item = document.createElement("div");
    item.className = "history-item" + (chat.id === activeChatId ? " active" : "");
    item.textContent = chat.title || "New chat";
    item.title = item.textContent;
    item.onclick = () => {
      activeChatId = chat.id;
      messages = chat.messages || [];
      renderMessages(); renderHistory();
    };
    host.appendChild(item);
  });
}
function newChat() {
  if (messages.length) saveChats();
  activeChatId = String(Date.now()) + Math.random().toString(16).slice(2, 6);
  messages = [];
  renderMessages(); renderHistory(); setStatus("New chat");
}
async function loadProjects() {
  const names = await window.cyberspace.listProjects();
  const select = $("projectSelect");
  select.innerHTML = "";
  names.forEach(name => {
    const option = document.createElement("option");
    option.value = name; option.textContent = name; select.appendChild(option);
  });
  if (!names.includes(activeProject)) activeProject = names[0] || "NewProject";
  select.value = activeProject;
  $("workspaceTitle").textContent = activeProject;
  await loadFiles();
}
async function loadFiles(folder = ".") {
  const host = $("fileTree");
  host.innerHTML = "";
  try {
    const entries = await window.cyberspace.listFiles(activeProject, folder);
    for (const entry of entries) {
      const item = document.createElement("div");
      item.className = "file-entry " + entry.type;
      item.style.paddingLeft = (10 + folder.split("/").filter(Boolean).length * 13) + "px";
      item.textContent = (entry.type === "directory" ? "▸ " : "▤ ") + entry.name;
      item.title = entry.path;
      item.onclick = async () => {
        if (entry.type === "directory") {
          const children = await window.cyberspace.listFiles(activeProject, entry.path);
          const old = host.querySelector('[data-folder="' + CSS.escape(entry.path) + '"]');
          if (old) { old.remove(); return; }
          const group = document.createElement("div");
          group.dataset.folder = entry.path;
          children.forEach(child => {
            const childItem = document.createElement("div");
            childItem.className = "file-entry " + child.type;
            childItem.style.paddingLeft = (23 + entry.path.split("/").length * 13) + "px";
            childItem.textContent = (child.type === "directory" ? "▸ " : "▤ ") + child.name;
            childItem.onclick = async ev => {
              ev.stopPropagation();
              if (child.type === "file") await openFile(child.path);
              else setStatus("Open nested folder: " + child.path);
            };
            group.appendChild(childItem);
          });
          item.after(group);
        } else await openFile(entry.path);
      };
      host.appendChild(item);
    }
  } catch (error) { setStatus("File explorer: " + error.message); }
}
async function openFile(file) {
  try {
    const value = await window.cyberspace.readFile(activeProject, file);
    currentFile = file;
    $("fileName").textContent = file;
    $("fileEditor").disabled = false;
    $("fileEditor").value = value;
    $("saveFile").disabled = false;
  } catch (error) { setStatus("Cannot open file: " + error.message); }
}
async function saveFile() {
  if (!currentFile) return;
  try {
    const result = await window.cyberspace.writeFile(activeProject, currentFile, $("fileEditor").value);
    setStatus(result + " (backup created if replacing)");
    await loadFiles();
  } catch (error) { setStatus("Save failed: " + error.message); }
}
function appendAssistant(text) {
  let target = document.querySelector(".message.assistant:last-child .body");
  if (!target) {
    const row = document.createElement("article");
    row.className = "message assistant";
    const role = document.createElement("div"); role.className = "role"; role.textContent = "CYBERSPACE AI";
    target = document.createElement("div"); target.className = "body";
    row.append(role, target); $("messages").appendChild(row);
  }
  target.textContent += text;
  $("messages").scrollTop = $("messages").scrollHeight;
}
function sendMessage() {
  const input = $("prompt");
  const text = input.value.trim();
  if (!text || busy) return;
  const selected = $("modelSelect").value;
  if (!selected) { setStatus("Connect a provider key and select a model first."); return; }
  const separator = selected.indexOf(":");
  const providerId = separator > 0 ? selected.slice(0, separator) : activeProviderId;
  const model = separator > 0 ? selected.slice(separator + 1) : selected;
  if (!activeChatId) activeChatId = String(Date.now());
  messages.push({ role: "user", content: text });
  renderMessages();
  input.value = "";
  busy = true; $("sendButton").disabled = true; setStatus("Generating…");
  window.cyberspace.sendChat({ providerId, model, messages, project: activeProject });
}
async function refreshModels() {
  const select = $("modelSelect");
  const selectedModel = select.value;
  const choices = [];
  for (const provider of providers) {
    if (!configuredKeys[provider.id]) continue;
    let models = provider.models || [];
    if (provider.id === "freellmapi" && !models.length) {
      try { models = await window.cyberspace.listModels(); }
      catch (error) { setStatus("FreeLLMAPI models unavailable: " + error.message); }
    }
    for (const model of models) {
      if (!model?.id) continue;
      const value = provider.id + ":" + model.id;
      if (!choices.some(item => item.value === value)) {
        choices.push({ value, label: provider.name + " — " + (model.name || model.id) });
      }
    }
    if (provider.id === "freellmapi" && !models.length) {
      choices.push({ value: "freellmapi:auto", label: "FreeLLMAPI Router — Auto" });
    }
  }
  select.innerHTML = "";
  for (const choice of choices) {
    const option = document.createElement("option");
    option.value = choice.value;
    option.textContent = choice.label;
    select.appendChild(option);
  }
  if (!choices.length) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "No connected keys — add keys in Providers & API keys";
    select.appendChild(option);
  }
  select.value = choices.some(item => item.value === selectedModel) ? selectedModel : (choices[0]?.value || "");
  setStatus(choices.length + " models available across connected providers");
}

let providers = [];
let configuredKeys = {};
let activeProviderId = localStorage.getItem("cyberspace.provider") || "freellmapi";
function providerMessage(text) { $("providerMessage").textContent = text; }
function fillProviderTemplate() {
  const id = $("providerTemplate").value;
  const defaults = {
    openai: ["OpenAI", "https://api.openai.com/v1", ["gpt-4o","gpt-4o-mini","o1-preview"]],
    anthropic: ["Anthropic", "https://api.anthropic.com/v1", ["claude-3-5-sonnet-latest","claude-3-5-haiku-latest"]],
    google: ["Google AI (Gemini)", "https://generativelanguage.googleapis.com/v1beta/openai", ["gemini-2.0-flash","gemini-1.5-pro"]],
    groq: ["Groq", "https://api.groq.com/openai/v1", ["llama-3.3-70b-versatile","mixtral-8x7b-32768"]],
    openrouter: ["OpenRouter", "https://openrouter.ai/api/v1", ["openrouter/auto","anthropic/claude-3.5-sonnet"]],
    freellmapi: ["FreeLLMAPI Router", "http://127.0.0.1:31415/v1", []],
    custom: ["Custom provider", "", []]
  };
  const item = defaults[id];
  $("providerName").value = item[0]; $("providerBaseUrl").value = item[1];
  $("providerModels").value = item[2].join("\n"); $("providerKey").value = "";
}
async function refreshProviders() {
  providers = await window.cyberspace.listProviders();
  configuredKeys = await window.ai.getConfiguredKeys();
  const status = await window.cyberspace.status();
  if (status.routerKeyConfigured) configuredKeys.freellmapi = true;
  const host = $("providerItems"); host.innerHTML = "";
  providers.forEach(provider => {
    const item = document.createElement("div"); item.className = "provider-item";
    const name = document.createElement("strong"); name.textContent = provider.name;
    const detail = document.createElement("small");
    const connected = Boolean(configuredKeys[provider.id] || provider.configured);
    detail.textContent = (connected ? "Key saved" : "Key not configured") + " · " + provider.models.length + " models";
    detail.className = connected ? "configured" : "missing";
    item.append(name, detail);
    item.onclick = async () => {
      activeProviderId = provider.id;
      localStorage.setItem("cyberspace.provider", activeProviderId);
      $("providerTemplate").value = provider.custom ? "custom" : provider.id;
      $("providerName").value = provider.name; $("providerBaseUrl").value = provider.baseUrl;
      $("providerModels").value = provider.models.map(x => x.id).join("\n");
      $("providerKey").value = "";
      providerMessage("Selected " + provider.name + ". Enter a new key only if you want to replace it.");
      await refreshModels();
    };
    host.appendChild(item);
  });
  if (!providers.some(x => x.id === activeProviderId) && providers.length) activeProviderId = providers[0].id;
  await refreshModels();
}
async function saveProviderForm() {
  const template = $("providerTemplate").value;
  const payload = {
    id: template === "custom" ? (activeProviderId.startsWith("custom-") ? activeProviderId : "custom-" + Date.now()) : template,
    template,
    name: $("providerName").value.trim(),
    baseUrl: $("providerBaseUrl").value.trim(),
    apiKey: $("providerKey").value.trim(),
    models: $("providerModels").value.split(/\r?\n/).map(x => x.trim()).filter(Boolean).map(id => ({ id, name: id }))
  };
  try {
    const result = await window.cyberspace.saveProvider(payload);
    activeProviderId = result.id;
    localStorage.setItem("cyberspace.provider", activeProviderId);
    $("providerKey").value = "";
    providerMessage("Saved " + result.name + ". API key encrypted.");
    await refreshProviders();
  } catch (error) { providerMessage("Save failed: " + error.message); }
}
async function testProviderConnection() {
  try {
    const template = $("providerTemplate").value;
    let id = template === "custom" ? activeProviderId : template;
    if ($("providerKey").value.trim()) {
      const saved = await window.cyberspace.saveProvider({
        id: template === "custom" ? (id.startsWith("custom-") ? id : "custom-" + Date.now()) : template,
        template, name: $("providerName").value.trim(), baseUrl: $("providerBaseUrl").value.trim(),
        apiKey: $("providerKey").value.trim(),
        models: $("providerModels").value.split(/\r?\n/).map(x => x.trim()).filter(Boolean).map(id => ({id,name:id}))
      });
      id = saved.id; activeProviderId = id; $("providerKey").value = "";
    }
    const result = await window.cyberspace.testProvider(id);
    providerMessage("Connection successful. " + result.modelCount + " models detected.");
    await refreshProviders();
  } catch (error) { providerMessage("Connection test failed: " + error.message); }
}
$("manageProviders").onclick = async () => {
  $("providerModal").classList.remove("hidden");
  try { await refreshProviders(); } catch (error) { providerMessage(error.message); }
};
$("closeProviders").onclick = () => $("providerModal").classList.add("hidden");
$("providerTemplate").onchange = fillProviderTemplate;
$("saveProvider").onclick = saveProviderForm;
$("testProvider").onclick = testProviderConnection;
$("modelSelect").onchange = () => {
  const selected = $("modelSelect").value;
  const providerId = selected.includes(":") ? selected.slice(0, selected.indexOf(":")) : activeProviderId;
  const chosen = providers.find(p => p.id === providerId);
  if (chosen) setStatus("Selected " + chosen.name + " · " + selected.slice(selected.indexOf(":") + 1));
};

window.cyberspace.onChunk(chunk => appendAssistant(chunk));
window.cyberspace.onInfo(info => {
  const route = info?.routedVia || "automatic router";
  $("routedBadge").textContent = "Routed via: " + route;
  $("routedBadge").classList.remove("hidden");
  $("connectionStatus").textContent = "Connected";
  setStatus("Provider route: " + route);
});
window.cyberspace.onHistory(history => { messages = history; });
window.cyberspace.onDone(() => {
  busy = false; $("sendButton").disabled = false; setStatus("Ready");
  saveChats();
});
window.cyberspace.onError(error => {
  appendAssistant("\n\nError: " + error);
  busy = false; $("sendButton").disabled = false; setStatus("Request failed");
  saveChats();
});
window.cyberspace.onWorkspaceRefresh(() => loadFiles());

$("sendButton").onclick = sendMessage;
$("setApiKey").onclick = async () => {
  const key = prompt("Enter your FreeLLMAPI key. It will be held in memory for this app session only:");
  if (!key) return;
  try {
    await window.cyberspace.setApiKey(key.trim());
    $("connectionStatus").textContent = "API key loaded";
    await refreshModels();
  } catch (error) { setStatus("API key setup failed: " + error.message); }
};
$("prompt").addEventListener("keydown", event => {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); sendMessage(); }
});
$("newChat").onclick = newChat;
$("refreshModels").onclick = refreshModels;
$("newProject").onclick = async () => {
  const name = prompt("New project folder name:");
  if (!name) return;
  try { activeProject = await window.cyberspace.createProject(name); await loadProjects(); setStatus("Project created: " + activeProject); }
  catch (error) { setStatus(error.message); }
};
$("projectSelect").onchange = async event => {
  activeProject = event.target.value; currentFile = null;
  $("fileEditor").value = ""; $("fileEditor").disabled = true; $("saveFile").disabled = true;
  $("fileName").textContent = "Select a file";
  $("workspaceTitle").textContent = activeProject;
  await loadFiles(); setStatus("Active project: " + activeProject);
};
$("toggleWorkspace").onclick = () => $("workspacePanel").classList.toggle("hidden");
$("closeWorkspace").onclick = () => $("workspacePanel").classList.add("hidden");
$("saveFile").onclick = saveFile;

(async function init() {
  try {
    const status = await window.cyberspace.status();
    $("gatewayText").textContent = status.apiUrl;
    $("connectionStatus").textContent = status.keyConfigured ? "API key loaded" : "API key missing";
    await loadProjects();
    await refreshProviders();
    chats = await window.cyberspace.loadChats();
    renderHistory();
    if (!status.keyConfigured) setStatus("Use API KEY to enter your key for this session.");
    else await refreshModels();
  } catch (error) { setStatus(error.message); }
})();

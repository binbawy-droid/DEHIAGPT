import React, { useEffect, useState } from "react";
import { supabase } from "./lib/supabase.js";
import { Plus, Trash2, ShieldCheck, RefreshCw } from "lucide-react";

async function apiRequest(action, method, body, query = "") {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in again to manage your model providers.");
  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/dehiagpt-api?action=${action}${query}`, {
    method,
    headers: {
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Request failed (${response.status})`);
  return payload;
}

const field = {
  width: "100%", height: 39, padding: "0 11px", border: "1px solid var(--line)",
  borderRadius: 8, background: "var(--bg)", color: "var(--text)", fontSize: 12
};

export default function ProviderManager({ onModelsChange }) {
  const [providers, setProviders] = useState([]);
  const [models, setModels] = useState([]);
  const [providerName, setProviderName] = useState("");
  const [providerId, setProviderId] = useState("openai-compatible");
  const [baseUrl, setBaseUrl] = useState("https://api.openai.com/v1");
  const [apiKey, setApiKey] = useState("");
  const [selectedProvider, setSelectedProvider] = useState("");
  const [modelId, setModelId] = useState("");
  const [modelName, setModelName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  async function refresh() {
    setBusy(true); setError("");
    try {
      const [p, m] = await Promise.all([
        apiRequest("providers", "GET"),
        apiRequest("models", "GET")
      ]);
      setProviders(p.providers || []);
      setModels(m.models || []);
      onModelsChange?.(m.models || []);
      if (!selectedProvider && p.providers?.length) setSelectedProvider(p.providers[0].id);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  useEffect(() => { refresh(); }, []);

  async function saveProvider(event) {
    event.preventDefault(); setBusy(true); setError(""); setStatus("");
    try {
      const result = await apiRequest("providers", "POST", {
        provider_id: providerId, display_name: providerName, base_url: baseUrl, api_key: apiKey
      });
      setApiKey("");
      setProviderName("");
      setSelectedProvider(result.provider?.id || "");
      setStatus("Provider key encrypted and saved. The secret is not returned to this browser.");
      await refresh();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function saveModel(event) {
    event.preventDefault(); setBusy(true); setError(""); setStatus("");
    try {
      await apiRequest("models", "POST", {
        provider_key_id: selectedProvider, model_id: modelId.trim(), display_name: modelName.trim() || modelId.trim()
      });
      setModelId(""); setModelName("");
      setStatus("Model added to your account library.");
      await refresh();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function deleteProvider(id) {
    if (!window.confirm("Delete this provider key and its connection?")) return;
    setBusy(true); setError(""); setStatus("");
    try {
      await apiRequest("providers", "DELETE", undefined, `&id=${encodeURIComponent(id)}`);
      setStatus("Provider deleted.");
      await refresh();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  return <div>
    <div className="settings-row" style={{alignItems:"flex-start"}}>
      <span className="settings-symbol"><ShieldCheck size={18}/></span>
      <div><strong>Encrypted BYOK vault</strong><p>Keys are sent over HTTPS to the hosted API and encrypted server-side. They are never saved in browser storage or returned by the API.</p></div>
      <button className="icon-btn" onClick={refresh} aria-label="Refresh providers" disabled={busy}><RefreshCw size={15}/></button>
    </div>

    <form onSubmit={saveProvider} style={{display:"grid",gap:9,padding:"14px 0",borderTop:"1px solid var(--line)"}}>
      <strong style={{fontSize:12}}>Add API provider</strong>
      <input style={field} value={providerName} onChange={e=>setProviderName(e.target.value)} placeholder="Provider name (e.g. OpenAI, My Gateway)" required />
      <input style={field} value={providerId} onChange={e=>setProviderId(e.target.value)} placeholder="Provider ID" required />
      <input style={field} type="url" value={baseUrl} onChange={e=>setBaseUrl(e.target.value)} placeholder="HTTPS API base URL" required />
      <input style={field} type="password" autoComplete="off" value={apiKey} onChange={e=>setApiKey(e.target.value)} placeholder="Provider API key" required />
      <button className="primary-wide" type="submit" disabled={busy || !apiKey.trim()} style={{marginTop:2}}><Plus size={14} style={{verticalAlign:"middle",marginRight:6}}/>Save encrypted provider</button>
    </form>

    <form onSubmit={saveModel} style={{display:"grid",gap:9,padding:"14px 0",borderTop:"1px solid var(--line)"}}>
      <strong style={{fontSize:12}}>Add a model to your library</strong>
      <select style={field} value={selectedProvider} onChange={e=>setSelectedProvider(e.target.value)} required>
        <option value="">Select a saved provider</option>
        {providers.map(p=><option key={p.id} value={p.id}>{p.display_name}</option>)}
      </select>
      <input style={field} value={modelId} onChange={e=>setModelId(e.target.value)} placeholder="Model ID (e.g. gpt-4.1)" required />
      <input style={field} value={modelName} onChange={e=>setModelName(e.target.value)} placeholder="Display name (optional)" />
      <button className="primary-wide" type="submit" disabled={busy || !selectedProvider || !modelId.trim()} style={{marginTop:2}}>Add model</button>
    </form>

    {error && <p role="alert" style={{fontSize:11,color:"#b33b32"}}>{error}</p>}
    {status && <p role="status" style={{fontSize:11,color:"#47744f"}}>{status}</p>}

    <div style={{borderTop:"1px solid var(--line)",paddingTop:13}}>
      <strong style={{fontSize:12}}>Saved providers</strong>
      {providers.length === 0 && <p style={{fontSize:11,color:"var(--muted)"}}>No providers saved yet.</p>}
      {providers.map(p=><div key={p.id} className="settings-row">
        <span className="settings-symbol"><ShieldCheck size={17}/></span>
        <div><strong>{p.display_name}</strong><p>{p.provider_id} · {p.status}</p></div>
        <button className="icon-btn" onClick={()=>deleteProvider(p.id)} disabled={busy} aria-label={`Delete ${p.display_name}`}><Trash2 size={15}/></button>
      </div>)}
    </div>
    <div style={{borderTop:"1px solid var(--line)",paddingTop:13}}>
      <strong style={{fontSize:12}}>Your model library</strong>
      {models.length === 0 && <p style={{fontSize:11,color:"var(--muted)"}}>Add a provider and then enter its model ID.</p>}
      {models.map(m=><div key={m.id} className="settings-row">
        <span className="settings-symbol">AI</span>
        <div><strong>{m.display_name}</strong><p>{m.provider_id} · {m.model_id}</p></div>
      </div>)}
    </div>
    <div className="security-note"><ShieldCheck size={14}/> Use a test or low-risk provider key first. Never share your key in chat.</div>
  </div>;
}

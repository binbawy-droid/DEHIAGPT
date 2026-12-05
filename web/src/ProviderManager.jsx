import React, { useEffect, useState } from "react";
import { supabase } from "./lib/supabase.js";
import { Plus, Trash2, ShieldCheck, RefreshCw, KeyRound, Download, ChevronDown, Info } from "lucide-react";
import { PROVIDER_CATALOG, PROVIDER_BY_ID } from "./providerCatalog.js";

async function apiRequest(action, method = "GET", body, query = "") {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Your session expired. Sign in again.");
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
  width: "100%", height: 40, padding: "0 11px", border: "1px solid var(--line)",
  borderRadius: 8, background: "var(--bg)", color: "var(--text)", fontSize: 12
};

export default function ProviderManager({ onModelsChange }) {
  const [providers, setProviders] = useState([]);
  const [models, setModels] = useState([]);
  const [showNewKey, setShowNewKey] = useState(false);
  const [providerName, setProviderName] = useState("");
  const [providerId, setProviderId] = useState("google");
  const [baseUrl, setBaseUrl] = useState(PROVIDER_BY_ID.google.baseUrl);

  const [apiKey, setApiKey] = useState("");
  const [discovered, setDiscovered] = useState([]);
  const [selectedModels, setSelectedModels] = useState([]);
  const [manualModel, setManualModel] = useState("");
  const [busy, setBusy] = useState(false);
  const [discoveringId, setDiscoveringId] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  async function refresh() {
    setBusy(true); setError("");
    try {
      const [p, m] = await Promise.all([apiRequest("providers"), apiRequest("models")]);
      setProviders(p.providers || []);
      setModels(m.models || []);
      onModelsChange?.(m.models || []);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  useEffect(() => { refresh(); }, []);

  async function discover(providerKeyId) {
    setDiscoveringId(providerKeyId); setError(""); setStatus("");
    try {
      const result = await apiRequest("discover_models", "GET", undefined, `&provider_key_id=${encodeURIComponent(providerKeyId)}`);
      setDiscovered(result.models || []);
      setSelectedModels((result.models || []).map(m => m.model_id));
      setStatus(result.count ? `Found ${result.count} models. Select the ones to add to your library.` : "The provider did not return any models. You can add a model ID manually.");
    } catch (e) { setError(e.message); setDiscovered([]); }
    finally { setDiscoveringId(""); }
  }

  async function saveProvider(event) {
    event.preventDefault(); setBusy(true); setError(""); setStatus(""); setDiscovered([]);
    try {
      const result = await apiRequest("providers", "POST", {
        provider_id: providerId, display_name: providerName, base_url: baseUrl, api_key: apiKey
      });
      setApiKey("");
      setProviderName("");
      setShowNewKey(false);
      if (result.provider?.id) setCurrentProviderId(result.provider.id);
      await refresh();
      if (result.provider?.id) await discover(result.provider.id);
      setStatus("Key saved in the encrypted vault. Model discovery completed or is ready below.");
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function addSelectedModels() {
    if (!discoveringId && !providers.length) return;
    const providerKeyId = currentProviderId;
    if (!providerKeyId) { setError("Select a provider before adding models."); return; }
    setBusy(true); setError(""); setStatus("");
    try {
      for (const model of discovered.filter(m => selectedModels.includes(m.model_id))) {
        await apiRequest("models", "POST", {
          provider_key_id: providerKeyId, model_id: model.model_id, display_name: model.display_name
        });
      }
      setStatus(`Added ${selectedModels.length} model(s) to your library.`);
      setDiscovered([]);
      await refresh();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  const [currentProviderId, setCurrentProviderId] = useState("");
  async function fetchForProvider(id) {
    setCurrentProviderId(id);
    await discover(id);
  }

  async function addManualModel(event) {
    event.preventDefault();
    if (!currentProviderId || !manualModel.trim()) { setError("Choose a provider and enter a model ID."); return; }
    setBusy(true); setError(""); setStatus("");
    try {
      await apiRequest("models", "POST", {
        provider_key_id: currentProviderId, model_id: manualModel.trim(), display_name: manualModel.trim()
      });
      setManualModel(""); setStatus("Model added."); await refresh();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function deleteProvider(id) {
    if (!window.confirm("Delete this provider key? Its linked model records will no longer be usable.")) return;
    setBusy(true); setError(""); setStatus("");
    try {
      await apiRequest("providers", "DELETE", undefined, `&id=${encodeURIComponent(id)}`);
      if (currentProviderId === id) { setCurrentProviderId(""); setDiscovered([]); }
      setStatus("Provider key deleted."); await refresh();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  return <div>
    <div className="settings-row" style={{alignItems:"flex-start"}}>
      <span className="settings-symbol"><ShieldCheck size={18}/></span>
      <div><strong>Encrypted API key vault</strong><p>Keys are encrypted by the hosted service. They are not stored in browser storage or returned to this page.</p></div>
      <button className="icon-btn" onClick={refresh} aria-label="Refresh" disabled={busy}><RefreshCw size={15}/></button>
    </div>

    {!showNewKey ? <button className="primary-wide" onClick={() => {setShowNewKey(true);setError("");setStatus("");}} style={{margin:"13px 0 16px"}}><Plus size={15} style={{verticalAlign:"middle",marginRight:7}}/>New key</button> :
      <form onSubmit={saveProvider} style={{display:"grid",gap:9,padding:"14px 0",borderTop:"1px solid var(--line)"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}><strong style={{fontSize:12}}>Connect a provider</strong><button type="button" className="icon-btn" onClick={()=>setShowNewKey(false)}><ChevronDown size={16}/></button></div>
        <input style={field} value={providerName} onChange={e=>setProviderName(e.target.value)} placeholder="Provider name (e.g. OpenAI, OpenRouter)" required />
        <select style={field} value={providerId} onChange={e=>{const selected=PROVIDER_BY_ID[e.target.value];setProviderId(e.target.value);setProviderName(selected?.name || "");setBaseUrl(selected?.baseUrl || "");}}>
          {PROVIDER_CATALOG.map(provider=><option key={provider.id} value={provider.id}>{provider.name}{provider.mode==="adapter-required" ? " — native adapter pending" : ""}</option>)}
        </select>
        <input style={field} type="url" value={baseUrl} onChange={e=>setBaseUrl(e.target.value)} placeholder={providerId === "cloudflare" ? "https://api.cloudflare.com/client/v4/accounts/YOUR_ACCOUNT_ID/ai/v1" : "HTTPS API base URL"} required />
        <div style={{display:"flex",gap:8,alignItems:"flex-start",fontSize:10,color:"var(--muted)",lineHeight:1.5}}>
          <Info size={13} style={{flexShrink:0,marginTop:1}}/>
          <span>{PROVIDER_BY_ID[providerId]?.note || "Use the provider's official HTTPS API base URL."} {PROVIDER_BY_ID[providerId]?.mode==="adapter-required" ? "This provider is listed for visibility, but its adapter is not yet enabled; model discovery/chat will not work yet." : providerId === "cloudflare" ? "Replace YOUR_ACCOUNT_ID with your 32-character Account ID. Use a Cloudflare API token with Workers AI Read and Workers AI Metadata Read permissions. Requests may be billable under your Cloudflare account." : PROVIDER_BY_ID[providerId]?.mode==="native" ? "DEHIAGPT uses this provider’s native API protocol through the encrypted hosted gateway." : "The hosted gateway uses the OpenAI-compatible /models and /chat/completions protocol."}</span>
        </div>
        <input style={field} type="password" autoComplete="new-password" value={apiKey} onChange={e=>setApiKey(e.target.value)} placeholder="Paste provider API key" required />
        <button className="primary-wide" type="submit" disabled={busy || !apiKey.trim()} style={{marginTop:4}}><KeyRound size={14} style={{verticalAlign:"middle",marginRight:7}}/>{busy ? "Saving…" : "Save key & fetch models"}</button>
      </form>
    }

    {error && <p role="alert" style={{fontSize:11,color:"#b33b32",lineHeight:1.5}}>{error}</p>}
    {status && <p role="status" style={{fontSize:11,color:"#47744f",lineHeight:1.5}}>{status}</p>}

    {discovered.length > 0 && <section style={{border:"1px solid var(--line)",borderRadius:10,padding:12,margin:"12px 0"}}>
      <strong style={{fontSize:12}}>Available models</strong>
      <p style={{fontSize:10,color:"var(--muted)",margin:"5px 0 10px"}}>Select models to add to your DEHIAGPT model picker.</p>
      <div style={{display:"grid",gap:7,maxHeight:190,overflowY:"auto"}}>
        {discovered.map(m=><label key={m.model_id} style={{display:"flex",gap:8,alignItems:"center",fontSize:11}}>
          <input type="checkbox" checked={selectedModels.includes(m.model_id)} onChange={e=>setSelectedModels(old=>e.target.checked?[...old,m.model_id]:old.filter(x=>x!==m.model_id))}/>
          <span>{m.display_name}</span><span style={{marginLeft:"auto",color:"var(--muted)",fontSize:9}}>{m.model_id}</span>
        </label>)}
      </div>
      <button className="primary-wide" onClick={addSelectedModels} disabled={busy || !selectedModels.length}>Add selected models ({selectedModels.length})</button>
    </section>}

    <div style={{borderTop:"1px solid var(--line)",paddingTop:13,marginTop:12}}>
      <strong style={{fontSize:12}}>Connected providers</strong>
      {providers.length === 0 && <p style={{fontSize:11,color:"var(--muted)"}}>No keys connected. Select New key to begin.</p>}
      {providers.map(p=><div key={p.id} className="settings-row">
        <span className="settings-symbol"><KeyRound size={16}/></span>
        <div><strong>{p.display_name}</strong><p>{p.provider_id} · {p.status}</p></div>
        <button className="icon-btn" title="Fetch models" onClick={()=>fetchForProvider(p.id)} disabled={!!discoveringId}><Download size={15}/></button>
        <button className="icon-btn" onClick={()=>deleteProvider(p.id)} disabled={busy} aria-label={`Delete ${p.display_name}`}><Trash2 size={15}/></button>
      </div>)}
    </div>

    <form onSubmit={addManualModel} style={{display:"grid",gap:8,borderTop:"1px solid var(--line)",paddingTop:13,marginTop:8}}>
      <strong style={{fontSize:12}}>Add a model manually</strong>
      <select style={field} value={currentProviderId} onChange={e=>setCurrentProviderId(e.target.value)} required>
        <option value="">Choose connected provider</option>{providers.map(p=><option key={p.id} value={p.id}>{p.display_name}</option>)}
      </select>
      <input style={field} value={manualModel} onChange={e=>setManualModel(e.target.value)} placeholder="Model ID (e.g. gpt-4.1)" required/>
      <button className="menu-add" type="submit" disabled={busy || !currentProviderId || !manualModel.trim()}><Plus size={13}/> Add model ID</button>
    </form>

    <div style={{borderTop:"1px solid var(--line)",paddingTop:13,marginTop:13}}>
      <strong style={{fontSize:12}}>Your model library ({models.length})</strong>
      {models.map(m=><div key={m.id} className="settings-row"><span className="settings-symbol">AI</span><div><strong>{m.display_name}</strong><p>{m.provider_id} · {m.model_id}</p></div></div>)}
    </div>
  </div>;
}

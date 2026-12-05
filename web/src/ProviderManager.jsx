import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabase.js";
import { Plus, Trash2, ShieldCheck, RefreshCw, KeyRound, Download, ChevronDown, Info, ExternalLink, Pencil, Power, CheckCircle2, AlertCircle } from "lucide-react";
import { PROVIDER_CATALOG, PROVIDER_BY_ID, GATEWAY_ENABLED_PROVIDER_IDS } from "./providerCatalog.js";

const GATEWAY_ENABLED = new Set(GATEWAY_ENABLED_PROVIDER_IDS);

async function apiRequest(action, method = "GET", body, query = "") {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Your session expired. Sign in again.");
  const response = await fetch(import.meta.env.VITE_SUPABASE_URL + "/functions/v1/dehiagpt-api?action=" + action + query, {
    method,
    headers: {
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      Authorization: "Bearer " + token,
      "Content-Type": "application/json"
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Request failed (" + response.status + ")");
  return payload;
}

const field = {
  width: "100%", minWidth: 0, height: 40, padding: "0 11px", border: "1px solid var(--line)",
  borderRadius: 8, background: "var(--bg)", color: "var(--text)", fontSize: 12
};
const muted = { color: "var(--muted)", fontSize: 10, lineHeight: 1.5 };
const actionButton = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "7px 9px", border: "1px solid var(--line)", borderRadius: 8, color: "var(--text)", background: "var(--panel)", fontSize: 11 };

export default function ProviderManager({ onModelsChange }) {
  const [providers, setProviders] = useState([]);
  const [models, setModels] = useState([]);
  const [showNewKey, setShowNewKey] = useState(false);
  const [providerName, setProviderName] = useState("");
  const [providerId, setProviderId] = useState("google");
  const [baseUrl, setBaseUrl] = useState(PROVIDER_BY_ID.google.baseUrl);
  const [apiKey, setApiKey] = useState("");
  const [multipleKeys, setMultipleKeys] = useState(false);
  const [accountId, setAccountId] = useState("");
  const [providerFilter, setProviderFilter] = useState("");
  const [discovered, setDiscovered] = useState([]);
  const [selectedModels, setSelectedModels] = useState([]);
  const [manualModel, setManualModel] = useState("");
  const [busy, setBusy] = useState(false);
  const [discoveringId, setDiscoveringId] = useState("");
  const [currentProviderId, setCurrentProviderId] = useState("");
  const [editingProvider, setEditingProvider] = useState(null);
  const [editName, setEditName] = useState("");
  const [editBaseUrl, setEditBaseUrl] = useState("");
  const [replacementKey, setReplacementKey] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  const availableProviders = useMemo(() => PROVIDER_CATALOG.filter(provider => provider.mode !== "keyless" && (
    provider.name.toLowerCase().includes(providerFilter.toLowerCase()) ||
    provider.id.toLowerCase().includes(providerFilter.toLowerCase())
  )), [providerFilter]);

  async function refresh() {
    setBusy(true);
    setError("");
    try {
      const [p, m, free] = await Promise.all([
        apiRequest("providers"),
        apiRequest("models"),
        apiRequest("free_models").catch(() => ({ models: [] })),
      ]);
      setProviders(p.providers || []);
      const combined = [...(m.models || []), ...(free.models || [])];
      setModels(combined);
      onModelsChange?.(combined);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  useEffect(() => { refresh(); }, []);

  async function discover(providerKeyId) {
    setCurrentProviderId(providerKeyId);
    setDiscoveringId(providerKeyId);
    setError("");
    setStatus("");
    try {
      const result = await apiRequest("discover_models", "GET", undefined, "&provider_key_id=" + encodeURIComponent(providerKeyId));
      setDiscovered(result.models || []);
      setSelectedModels((result.models || []).map(m => m.model_id));
      setStatus(result.count ? "Key check passed. Found " + result.count + " models; select the ones to add." : "Key check completed. No models were listed; add a model ID manually if the provider supports it.");
    } catch (e) { setError(e.message); setDiscovered([]); }
    finally { setDiscoveringId(""); }
  }

  async function saveProvider(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setStatus("");
    setDiscovered([]);
    if (!GATEWAY_ENABLED.has(providerId)) {
      setError("This provider is listed for reference, but its DEHIAGPT gateway adapter is not enabled yet.");
      setBusy(false);
      return;
    }
    let resolvedBaseUrl = baseUrl.trim();
    if (providerId === "cloudflare") {
      if (!/^[a-f0-9]{32}$/i.test(accountId.trim())) {
        setError("Cloudflare requires its 32-character Account ID.");
        setBusy(false);
        return;
      }
      resolvedBaseUrl = resolvedBaseUrl.replace("YOUR_ACCOUNT_ID", accountId.trim());
    }
    const keyValues = multipleKeys
      ? [...new Set(apiKey.split(/[\n,]+/).map(value => value.trim()).filter(Boolean))]
      : [apiKey.trim()];
    if (!keyValues.length || keyValues.some(value => value.length < 8)) {
      setError("Enter one or more valid API keys. Use one key per line in multiple-key mode.");
      setBusy(false);
      return;
    }
    if (!providerName.trim() || !resolvedBaseUrl) {
      setError("Provider name and API base URL are required.");
      setBusy(false);
      return;
    }
    try {
      let saved = 0;
      let lastProviderId = "";
      const failures = [];
      for (let i = 0; i < keyValues.length; i++) {
        try {
          const result = await apiRequest("providers", "POST", {
            provider_id: providerId,
            display_name: keyValues.length > 1 ? providerName.trim() + " " + (i + 1) : providerName.trim(),
            base_url: resolvedBaseUrl,
            api_key: keyValues[i]
          });
          if (result.provider?.id) lastProviderId = result.provider.id;
          saved++;
        } catch (e) { failures.push("Key " + (i + 1) + ": " + e.message); }
      }
      setApiKey("");
      setAccountId("");
      setProviderName("");
      setShowNewKey(false);
      await refresh();
      if (lastProviderId) await discover(lastProviderId);
      if (failures.length) setError(saved + " key(s) saved; " + failures.join(" · "));
      else setStatus(saved + " provider key(s) encrypted and saved. The key check/model discovery has been started.");
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function addSelectedModels() {
    const providerKeyId = currentProviderId;
    if (!providerKeyId) { setError("Select a connected provider before adding models."); return; }
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const selected = discovered.filter(model => selectedModels.includes(model.model_id));
      for (const model of selected) {
        await apiRequest("models", "POST", {
          provider_key_id: providerKeyId, model_id: model.model_id, display_name: model.display_name
        });
      }
      setStatus("Added " + selected.length + " model(s) to your DEHIAGPT library.");
      setDiscovered([]);
      await refresh();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function addManualModel(event) {
    event.preventDefault();
    if (!currentProviderId || !manualModel.trim()) { setError("Choose a connected provider and enter a model ID."); return; }
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await apiRequest("models", "POST", {
        provider_key_id: currentProviderId, model_id: manualModel.trim(), display_name: manualModel.trim()
      });
      setManualModel("");
      setStatus("Model added to your library.");
      await refresh();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  function beginEdit(provider) {
    setEditingProvider(provider);
    setEditName(provider.display_name || "");
    setEditBaseUrl(provider.base_url || "");
    setReplacementKey("");
    setError("");
    setStatus("");
  }

  async function saveEdit(event) {
    event.preventDefault();
    if (!editingProvider) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await apiRequest("providers", "PATCH", {
        display_name: editName.trim(),
        base_url: editBaseUrl.trim(),
        ...(replacementKey.trim() ? { api_key: replacementKey.trim() } : {})
      }, "&id=" + encodeURIComponent(editingProvider.id));
      setEditingProvider(null);
      setReplacementKey("");
      setStatus("Provider settings updated. The secret is never returned to the browser.");
      await refresh();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function toggleProvider(provider) {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await apiRequest("providers", "PATCH", { status: provider.status === "active" ? "disabled" : "active" }, "&id=" + encodeURIComponent(provider.id));
      setStatus(provider.status === "active" ? "Provider key disabled." : "Provider key enabled.");
      await refresh();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function deleteProvider(provider) {
    if (!window.confirm("Delete this provider key? Its linked model records will no longer be usable.")) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await apiRequest("providers", "DELETE", undefined, "&id=" + encodeURIComponent(provider.id));
      if (currentProviderId === provider.id) { setCurrentProviderId(""); setDiscovered([]); }
      setStatus("Provider key deleted.");
      await refresh();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  return <div>
    <div className="settings-row" style={{alignItems:"flex-start"}}>
      <span className="settings-symbol"><ShieldCheck size={18}/></span>
      <div style={{flex:1}}>
        <strong>Encrypted provider key manager</strong>
        <p>Provider credentials are encrypted in the hosted vault. Plaintext keys are never returned to this page or stored in browser storage.</p>
        <p style={muted}>Inspired by FreeLLMAPI's key-management workflow; implemented against DEHIAGPT's own account vault and gateway.</p>
      </div>
      <button className="icon-btn" onClick={refresh} aria-label="Refresh provider keys" disabled={busy}><RefreshCw size={15}/></button>
    </div>

    <div style={{padding:"12px 13px",margin:"12px 0",border:"1px solid var(--line)",borderRadius:10,background:"var(--soft)"}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8}}>
        <strong style={{fontSize:12}}>Free models · No API key</strong>
        <span style={{fontSize:10,color:"var(--muted)"}}>{models.filter(model => model.is_free).length} available</span>
      </div>
      <p style={{...muted,margin:"6px 0 8px"}}>Public shared inference. Select one from the chat model picker. Free capacity can be queued, rate-limited, or temporarily unavailable.</p>
      <div style={{display:"flex",flexWrap:"wrap",gap:5}}>
        {models.filter(model => model.is_free).slice(0,8).map(model => <span key={model.id} style={{fontSize:10,padding:"5px 7px",borderRadius:6,border:"1px solid var(--line)",background:"var(--panel)"}}>{model.display_name}</span>)}
      </div>
    </div>

    {!showNewKey ? <button className="primary-wide" onClick={() => {setShowNewKey(true);setError("");setStatus("");}} style={{margin:"13px 0 16px"}}><Plus size={15} style={{verticalAlign:"middle",marginRight:7}}/>New provider key</button> :
      <form onSubmit={saveProvider} style={{display:"grid",gap:9,padding:"14px 0",borderTop:"1px solid var(--line)"}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}><strong style={{fontSize:12}}>Connect provider credentials</strong><button type="button" className="icon-btn" onClick={()=>setShowNewKey(false)}><ChevronDown size={16}/></button></div>
        <input style={field} value={providerFilter} onChange={e=>setProviderFilter(e.target.value)} placeholder="Search provider catalogue…" aria-label="Search providers"/>
        <select style={field} value={providerId} onChange={e=>{
          const selected=PROVIDER_BY_ID[e.target.value];
          setProviderId(e.target.value);
          setProviderName(selected?.name || "");
          setBaseUrl(selected?.baseUrl || "");
          setAccountId("");
        }}>
          {availableProviders.map(provider=><option key={provider.id} value={provider.id} disabled={!GATEWAY_ENABLED.has(provider.id)}>
            {provider.name}{!GATEWAY_ENABLED.has(provider.id) ? " — gateway adapter pending" : ""}
          </option>)}
        </select>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
          <span style={muted}>{GATEWAY_ENABLED.has(providerId) ? "Gateway configuration available" : "Configuration is listed, but cannot be activated until its adapter is implemented."}</span>
          {PROVIDER_BY_ID[providerId]?.keyUrl && <a href={PROVIDER_BY_ID[providerId].keyUrl} target="_blank" rel="noopener noreferrer" style={{fontSize:10,display:"inline-flex",alignItems:"center",gap:4,color:"var(--text)"}}>Get API key <ExternalLink size={11}/></a>}
        </div>
        <input style={field} value={providerName} onChange={e=>setProviderName(e.target.value)} placeholder="Key label (e.g. Personal OpenAI)" required />
        {providerId === "cloudflare" && <input style={field} value={accountId} onChange={e=>setAccountId(e.target.value)} placeholder="Cloudflare Account ID (32 characters)" required />}
        <input style={field} type="url" value={baseUrl} onChange={e=>setBaseUrl(e.target.value)} placeholder="HTTPS API base URL" required />
        <div style={{display:"flex",gap:8,alignItems:"center",fontSize:10,color:"var(--muted)",lineHeight:1.5}}>
          <Info size={13} style={{flexShrink:0}}/>
          <span>{PROVIDER_BY_ID[providerId]?.note || "Use the provider's official HTTPS API base URL."} {providerId === "cloudflare" ? "Use a Cloudflare token with Workers AI read and model metadata read permissions." : "DEHIAGPT checks the provider endpoint and model discovery after saving."}</span>
        </div>
        <label style={{display:"flex",gap:7,alignItems:"center",fontSize:11,color:"var(--muted)"}}>
          <input type="checkbox" checked={multipleKeys} onChange={e=>setMultipleKeys(e.target.checked)}/> Add multiple keys (one per line)
        </label>
        {multipleKeys ?
          <textarea style={{...field,height:100,padding:"9px 11px",resize:"vertical",fontFamily:"monospace"}} value={apiKey} onChange={e=>setApiKey(e.target.value)} placeholder={"Paste one provider API key per line"} required/> :
          <input style={field} type="password" autoComplete="new-password" value={apiKey} onChange={e=>setApiKey(e.target.value)} placeholder="Paste provider API key" required/>
        }
        <button className="primary-wide" type="submit" disabled={busy || !apiKey.trim() || !GATEWAY_ENABLED.has(providerId)} style={{marginTop:4}}><KeyRound size={14} style={{verticalAlign:"middle",marginRight:7}}/>{busy ? "Saving…" : multipleKeys ? "Encrypt and save keys" : "Save key & check provider"}</button>
      </form>
    }

    {error && <p role="alert" style={{fontSize:11,color:"#b33b32",lineHeight:1.5,whiteSpace:"pre-wrap"}}><AlertCircle size={13} style={{verticalAlign:"middle",marginRight:5}}/>{error}</p>}
    {status && <p role="status" style={{fontSize:11,color:"#47744f",lineHeight:1.5}}><CheckCircle2 size={13} style={{verticalAlign:"middle",marginRight:5}}/>{status}</p>}

    {editingProvider && <form onSubmit={saveEdit} style={{display:"grid",gap:9,padding:13,margin:"12px 0",border:"1px solid var(--line)",borderRadius:10}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}><strong style={{fontSize:12}}>Edit {editingProvider.display_name}</strong><button type="button" className="icon-btn" onClick={()=>setEditingProvider(null)}><ChevronDown size={16}/></button></div>
      <label style={muted}>Display label<input style={{...field,marginTop:5}} value={editName} onChange={e=>setEditName(e.target.value)} required/></label>
      <label style={muted}>API base URL<input style={{...field,marginTop:5}} type="url" value={editBaseUrl} onChange={e=>setEditBaseUrl(e.target.value)} required/></label>
      <label style={muted}>Replace API key (leave blank to keep current key)<input style={{...field,marginTop:5}} type="password" autoComplete="new-password" value={replacementKey} onChange={e=>setReplacementKey(e.target.value)} placeholder="New key is optional"/></label>
      <button className="primary-wide" type="submit" disabled={busy || !editName.trim() || !editBaseUrl.trim()}>{busy ? "Saving…" : "Save provider settings"}</button>
    </form>}

    {discovered.length > 0 && <section style={{border:"1px solid var(--line)",borderRadius:10,padding:12,margin:"12px 0"}}>
      <strong style={{fontSize:12}}>Discovered models ({discovered.length})</strong>
      <p style={{fontSize:10,color:"var(--muted)",margin:"5px 0 10px"}}>Choose which model IDs to add to your DEHIAGPT library.</p>
      <div style={{display:"flex",gap:8,marginBottom:8}}>
        <button type="button" style={actionButton} onClick={()=>setSelectedModels(discovered.map(m=>m.model_id))}>Select all</button>
        <button type="button" style={actionButton} onClick={()=>setSelectedModels([])}>Clear</button>
      </div>
      <div style={{display:"grid",gap:7,maxHeight:190,overflowY:"auto"}}>
        {discovered.map(m=><label key={m.model_id} style={{display:"flex",gap:8,alignItems:"center",fontSize:11}}>
          <input type="checkbox" checked={selectedModels.includes(m.model_id)} onChange={e=>setSelectedModels(old=>e.target.checked?[...old,m.model_id]:old.filter(x=>x!==m.model_id))}/>
          <span>{m.display_name}</span><span style={{marginLeft:"auto",color:"var(--muted)",fontSize:9}}>{m.model_id}</span>
        </label>)}
      </div>
      <button className="primary-wide" onClick={addSelectedModels} disabled={busy || !selectedModels.length}>Add selected models ({selectedModels.length})</button>
    </section>}

    <div style={{borderTop:"1px solid var(--line)",paddingTop:13,marginTop:12}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8}}><strong style={{fontSize:12}}>Connected provider keys ({providers.length})</strong><span style={muted}>Key values stay hidden</span></div>
      {providers.length === 0 && <p style={{fontSize:11,color:"var(--muted)"}}>No provider keys connected. Select New provider key to begin.</p>}
      {providers.map(p=><div key={p.id} className="settings-row" style={{alignItems:"center",gap:8}}>
        <span className="settings-symbol"><KeyRound size={16}/></span>
        <div style={{flex:1,minWidth:0}}>
          <strong>{p.display_name}</strong>
          <p>{p.provider_id} · {p.status} · fingerprint {p.key_fingerprint ? p.key_fingerprint.slice(-6) : "unavailable"}</p>
          <p style={muted}>{p.base_url}</p>
        </div>
        <button style={actionButton} title="Check key and discover models" onClick={()=>discover(p.id)} disabled={!!discoveringId || p.status !== "active"}><Download size={13}/>{discoveringId===p.id?"Checking":"Check"}</button>
        <button style={actionButton} title="Edit key settings" onClick={()=>beginEdit(p)} disabled={busy}><Pencil size={13}/></button>
        <button style={actionButton} title={p.status==="active"?"Disable key":"Enable key"} onClick={()=>toggleProvider(p)} disabled={busy}><Power size={13}/></button>
        <button className="icon-btn" onClick={()=>deleteProvider(p)} disabled={busy} aria-label={"Delete " + p.display_name}><Trash2 size={15}/></button>
      </div>)}
    </div>

    <form onSubmit={addManualModel} style={{display:"grid",gap:8,borderTop:"1px solid var(--line)",paddingTop:13,marginTop:8}}>
      <strong style={{fontSize:12}}>Add a model manually</strong>
      <select style={field} value={currentProviderId} onChange={e=>setCurrentProviderId(e.target.value)} required>
        <option value="">Choose connected provider</option>{providers.filter(p=>p.status==="active").map(p=><option key={p.id} value={p.id}>{p.display_name}</option>)}
      </select>
      <input style={field} value={manualModel} onChange={e=>setManualModel(e.target.value)} placeholder="Model ID (e.g. gemini-2.5-flash)" required/>
      <button className="menu-add" type="submit" disabled={busy || !currentProviderId || !manualModel.trim()}><Plus size={13}/> Add model ID</button>
    </form>

    <div style={{borderTop:"1px solid var(--line)",paddingTop:13,marginTop:13}}>
      <strong style={{fontSize:12}}>Your model library ({models.length})</strong>
      {models.map(m=><div key={m.id} className="settings-row"><span className="settings-symbol">AI</span><div><strong>{m.display_name}</strong><p>{m.provider_id} · {m.model_id}</p></div></div>)}
    </div>
  </div>;
}

import React, { useEffect, useState } from "react";
import { supabase } from "./lib/supabase.js";
import { UserRound, SlidersHorizontal, Palette, ShieldCheck, Save } from "lucide-react";

const field = {
  width:"100%", height:40, padding:"0 11px", border:"1px solid var(--line)",
  borderRadius:8, background:"var(--bg)", color:"var(--text)", fontSize:12
};

export default function UserSettings({ session, models = [], dark, onThemeChange, onModelChange }) {
  const meta = session?.user?.user_metadata || {};
  const [displayName, setDisplayName] = useState(meta.display_name || meta.full_name || "");
  const [responseStyle, setResponseStyle] = useState(meta.response_style || "balanced");
  const [defaultModel, setDefaultModel] = useState(meta.default_model_id || "");
  const [theme, setTheme] = useState(meta.theme || (dark ? "dark" : "light"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    const m = session?.user?.user_metadata || {};
    setDisplayName(m.display_name || m.full_name || "");
    setResponseStyle(m.response_style || "balanced");
    setDefaultModel(m.default_model_id || "");
    setTheme(m.theme || (dark ? "dark" : "light"));
  }, [session?.user?.id]);

  async function save(event) {
    event.preventDefault(); setBusy(true); setError(""); setStatus("");
    try {
      const { error: updateError } = await supabase.auth.updateUser({
        data: {
          display_name: displayName.trim(),
          response_style: responseStyle,
          default_model_id: defaultModel,
          theme
        }
      });
      if (updateError) throw updateError;
      onThemeChange?.(theme === "dark");
      onModelChange?.(defaultModel);
      setStatus("Your preferences have been saved to your account.");
    } catch (e) { setError(e.message || "Could not save settings."); }
    finally { setBusy(false); }
  }

  return <form onSubmit={save} style={{display:"grid",gap:14}}>
    <div className="settings-row">
      <span className="settings-symbol"><UserRound size={17}/></span>
      <div><strong>Account</strong><p>{session?.user?.email || "Signed-in account"}</p></div>
    </div>
    <label style={{display:"grid",gap:6,fontSize:11,fontWeight:600}}>Display name
      <input style={field} value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="How should DEHIAGPT address you?"/>
    </label>
    <div style={{borderTop:"1px solid var(--line)",paddingTop:13,display:"grid",gap:10}}>
      <div style={{display:"flex",alignItems:"center",gap:8,fontSize:12,fontWeight:700}}><SlidersHorizontal size={15}/> Personalisation</div>
      <label style={{display:"grid",gap:6,fontSize:11,fontWeight:600}}>Response style
        <select style={field} value={responseStyle} onChange={e=>setResponseStyle(e.target.value)}>
          <option value="balanced">Balanced</option><option value="concise">Concise</option><option value="detailed">Detailed</option><option value="technical">Technical</option>
        </select>
      </label>
      <label style={{display:"grid",gap:6,fontSize:11,fontWeight:600}}>Default model
        <select style={field} value={defaultModel} onChange={e=>setDefaultModel(e.target.value)}>
          <option value="">Choose each time</option>
          {models.map(m=><option key={m.id} value={m.id}>{m.display_name}</option>)}
        </select>
      </label>
      <label style={{display:"grid",gap:6,fontSize:11,fontWeight:600}}>Appearance
        <select style={field} value={theme} onChange={e=>setTheme(e.target.value)}>
          <option value="light">Light</option><option value="dark">Dark</option>
        </select>
      </label>
    </div>
    <div className="security-note" style={{justifyContent:"flex-start"}}><ShieldCheck size={14}/> Preferences are saved to your signed-in account.</div>
    {error && <p role="alert" style={{fontSize:11,color:"#b33b32"}}>{error}</p>}
    {status && <p role="status" style={{fontSize:11,color:"#47744f"}}>{status}</p>}
    <button className="primary-wide" type="submit" disabled={busy}><Save size={14} style={{verticalAlign:"middle",marginRight:7}}/>{busy ? "Saving…" : "Save preferences"}</button>
  </form>;
}

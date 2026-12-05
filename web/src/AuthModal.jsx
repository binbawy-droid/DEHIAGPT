import React, { useState } from "react";
import { supabase } from "./lib/supabase.js";
import { X, ShieldCheck } from "lucide-react";

export default function AuthModal({ onClose, onSuccess }) {
  const [mode, setMode] = useState("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (!supabase) { setError("Account service is not configured. Refresh after deployment."); return; }
    setBusy(true); setError(""); setInfo("");
    try {
      if (mode === "signup") {
        const { data, error: authError } = await supabase.auth.signUp({ email: email.trim(), password });
        if (authError) throw authError;
        if (data.session) onSuccess();
        else setInfo("Account created. Check your email for the confirmation link, then sign in.");
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (authError) throw authError;
        onSuccess();
      }
    } catch (e) { setError(e.message || "Authentication failed."); }
    finally { setBusy(false); }
  }

  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <section className="settings-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
      <div className="modal-head"><div><div className="eyebrow">DEHIAGPT ACCOUNT</div><h2 id="auth-title">{mode === "signin" ? "Welcome back" : "Create your account"}</h2></div><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={19}/></button></div>
      <p className="modal-intro">Sign in to keep your workspace connected across browser and desktop.</p>
      <form onSubmit={submit} style={{display:"grid",gap:11}}>
        <label style={{fontSize:11,fontWeight:600}}>Email address<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" style={fieldStyle}/></label>
        <label style={{fontSize:11,fontWeight:600}}>Password<input type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters" style={fieldStyle}/></label>
        {error && <p role="alert" style={{color:"#b33b32",fontSize:11,margin:0}}>{error}</p>}
        {info && <p role="status" style={{color:"#47744f",fontSize:11,margin:0}}>{info}</p>}
        <button className="primary-wide" disabled={busy} type="submit">{busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}</button>
      </form>
      <button onClick={()=>{setMode(mode==="signin"?"signup":"signin");setError("");setInfo("");}} style={{width:"100%",border:0,background:"none",padding:"14px 0 2px",fontSize:11,color:"var(--muted)"}}>{mode==="signin" ? "New to DEHIAGPT? Create an account" : "Already registered? Sign in"}</button>
      <div className="security-note"><ShieldCheck size={14}/> Your password is handled by Supabase Auth, not stored by DEHIAGPT.</div>
    </section>
  </div>;
}

const fieldStyle = {display:"block",width:"100%",boxSizing:"border-box",marginTop:6,height:40,padding:"0 11px",border:"1px solid var(--line)",borderRadius:8,background:"var(--panel)",color:"var(--text)",font:"12px inherit",outline:"none"};

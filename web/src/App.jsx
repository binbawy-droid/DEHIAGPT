import { useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

const starterMessages = [
  { role: "assistant", content: "DEHIAGPT Web is ready. Sign in to use your private AI workspace. Connect a server-side model in the deployment settings to begin." }
];

export default function App() {
  const [session, setSession] = useState(null);
  const [authMode, setAuthMode] = useState("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [messages, setMessages] = useState(starterMessages);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [modelLabel, setModelLabel] = useState("AI workspace");
  const [error, setError] = useState("");

  const configured = Boolean(supabase);
  const canSend = useMemo(() => Boolean(session?.access_token && draft.trim() && !sending), [session, draft, sending]);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) setMessages(starterMessages);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function handleAuth(event) {
    event.preventDefault();
    if (!supabase) return;
    setAuthBusy(true); setAuthMessage(""); setError("");
    try {
      const result = authMode === "signup"
        ? await supabase.auth.signUp({ email: email.trim(), password })
        : await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (result.error) throw result.error;
      if (authMode === "signup" && !result.data.session) {
        setAuthMessage("Account created. Check your email to confirm the address, then sign in.");
      } else {
        setSession(result.data.session);
        setAuthMessage("Signed in.");
      }
    } catch (err) {
      setError(err.message || "Authentication failed.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function signOut() {
    if (!supabase) return;
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) setError(signOutError.message);
    setSession(null); setMessages(starterMessages);
  }

  async function sendMessage(event) {
    event?.preventDefault();
    const content = draft.trim();
    if (!content || !session?.access_token || sending) return;
    const next = [...messages, { role: "user", content }];
    setMessages(next); setDraft(""); setSending(true); setError("");
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ messages: next.filter(m => m.role === "user" || m.role === "assistant").slice(-20) })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || `Request failed (${response.status})`);
      setMessages(current => [...current, { role: "assistant", content: payload.reply || "The model returned an empty response." }]);
      if (payload.model) setModelLabel(payload.model);
    } catch (err) {
      setError(err.message || "Could not reach the AI service.");
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="DEHIAGPT home"><span className="brand-mark">D</span><span>DEHIA<span className="brand-light">GPT</span><small>BINBAWY TECH UG</small></span></a>
        <div className="top-actions"><span className="status-dot" /> <span>{session ? "Private session" : "Secure workspace"}</span>{session && <button className="quiet-button" onClick={signOut}>Sign out</button>}</div>
      </header>

      {!configured ? (
        <section className="setup-panel">
          <div className="eyebrow">WEB EDITION · INITIAL SETUP</div>
          <h1>Your AI workspace,<br /><em>available in the browser.</em></h1>
          <p>Authentication is not configured yet. Add the Supabase project URL and publishable/anon key as Vercel environment variables prefixed with <code>VITE_</code>, then redeploy.</p>
          <div className="setup-list"><span>01</span> Create or select a Supabase project <span>02</span> Enable Email authentication <span>03</span> Add the environment variables</div>
          <p className="muted">No API key is requested or stored in this page. AI provider credentials belong only in server-side deployment variables.</p>
        </section>
      ) : !session ? (
        <section className="auth-wrap">
          <div className="auth-card">
            <div className="eyebrow">PRIVATE ACCESS</div>
            <h1>{authMode === "signin" ? "Welcome back." : "Create your account."}</h1>
            <p className="muted">Sign in to access your DEHIAGPT workspace.</p>
            <form onSubmit={handleAuth}>
              <label>Email address<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></label>
              <label>Password<input type="password" autoComplete={authMode === "signin" ? "current-password" : "new-password"} minLength={8} required value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 8 characters" /></label>
              <button className="primary-button" disabled={authBusy}>{authBusy ? "Please wait…" : authMode === "signin" ? "Sign in" : "Create account"}</button>
            </form>
            <div className="switch-auth">{authMode === "signin" ? "New to DEHIAGPT?" : "Already registered?"} <button onClick={() => { setAuthMode(authMode === "signin" ? "signup" : "signin"); setAuthMessage(""); setError(""); }}>{authMode === "signin" ? "Create an account" : "Sign in"}</button></div>
            {authMessage && <p className="notice">{authMessage}</p>}
            {error && <p className="error">{error}</p>}
          </div>
        </section>
      ) : (
        <section className="workspace">
          <aside className="rail"><div className="rail-icon active">✳</div><div className="rail-icon">⌘</div><div className="rail-spacer" /><div className="avatar">{(session.user.email || "U").slice(0,1).toUpperCase()}</div></aside>
          <div className="chat-column">
            <div className="workspace-heading"><div><div className="eyebrow">YOUR WORKSPACE</div><h1>What are we building?</h1></div><span className="model-pill">{modelLabel}</span></div>
            <div className="conversation">
              {messages.map((message, index) => <article className={`message ${message.role}`} key={index}><div className="message-avatar">{message.role === "assistant" ? "D" : (session.user.email || "U").slice(0,1).toUpperCase()}</div><div><div className="message-role">{message.role === "assistant" ? "DEHIAGPT" : "YOU"}</div><p>{message.content}</p></div></article>)}
              {sending && <article className="message assistant"><div className="message-avatar">D</div><div><div className="message-role">DEHIAGPT</div><p className="typing">Thinking<span>.</span><span>.</span><span>.</span></p></div></article>}
            </div>
            <form className="composer" onSubmit={sendMessage}><textarea value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }} placeholder="Ask DEHIAGPT to plan, code, explain or research…" rows={3} /><div className="composer-footer"><span>Enter to send · Shift + Enter for a new line</span><button className="send-button" disabled={!canSend}>{sending ? "Working…" : "Send ↗"}</button></div></form>
            {error && <p className="error inline-error">{error}</p>}
            <p className="privacy-note">AI requests are processed by the configured provider. Do not submit passwords, private keys or sensitive personal data.</p>
          </div>
        </section>
      )}
      <footer>DEHIAGPT <span>·</span> A BINBAWY TECH UG product <span>·</span> Web edition preview</footer>
    </main>
  );
}

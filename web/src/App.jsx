import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

const prompts = [
  { icon: "</>", title: "Explain this code", text: "Explain this code step by step and identify any bugs or improvements." },
  { icon: "◉", title: "Plan a project", text: "Help me plan a software project, including milestones, architecture and a realistic build plan." },
  { icon: "✳", title: "Brainstorm ideas", text: "Give me practical software business ideas I can build and validate with a small budget." }
];

export default function App() {
  const [session, setSession] = useState(null);
  const [authMode, setAuthMode] = useState("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [modelLabel, setModelLabel] = useState("DEHIAGPT");
  const [error, setError] = useState("");
  const [showModelMenu, setShowModelMenu] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [activePanel, setActivePanel] = useState("");
  const [attachments, setAttachments] = useState([]);
  const fileRef = useRef(null);

  const configured = Boolean(supabase);
  const canSend = useMemo(() => Boolean(session?.access_token && (draft.trim() || attachments.length) && !sending), [session, draft, attachments, sending]);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) { setMessages([]); setAttachments([]); }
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
      if (authMode === "signup" && !result.data.session) setAuthMessage("Account created. Check your email to confirm your address, then sign in.");
      else { setSession(result.data.session); setAuthMessage("Signed in."); }
    } catch (err) { setError(err.message || "Authentication failed."); }
    finally { setAuthBusy(false); }
  }

  async function signOut() {
    if (!supabase) return;
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) setError(signOutError.message);
    setSession(null); setMessages([]); setAttachments([]);
  }

  function newChat() {
    setMessages([]); setDraft(""); setAttachments([]); setError(""); setActivePanel("");
  }

  async function sendMessage(event) {
    event?.preventDefault();
    const content = draft.trim();
    if (!content || !session?.access_token || sending) return;
    const next = [...messages, { role: "user", content }];
    setMessages(next); setDraft(""); setAttachments([]); setSending(true); setError("");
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
    } catch (err) { setError(err.message || "Could not reach the AI service."); }
    finally { setSending(false); }
  }

  const recentPrompts = messages.filter(m => m.role === "user").slice(-5).reverse();

  return (
    <main className="app-shell">
      {!configured ? (
        <section className="setup-screen">
          <div className="setup-card"><div className="brand-mark large">D</div><div className="eyebrow">DEHIAGPT · WEB EDITION</div><h1>Connect your workspace.</h1>
            <p>Authentication is not configured yet. Add the Supabase project URL and publishable/anon key as Vercel environment variables prefixed with <code>VITE_</code>, then redeploy.</p>
            <p className="muted">Keep AI provider credentials in server-side deployment variables. Never place secret keys in browser code.</p>
          </div>
        </section>
      ) : !session ? (
        <section className="auth-screen">
          <div className="auth-brand"><div className="brand-mark">D</div><span>DEHIA<span className="brand-light">GPT</span><small>BINBAWY TECH UG</small></span></div>
          <div className="auth-card">
            <div className="orb auth-orb">✦</div><div className="eyebrow">YOUR PRIVATE AI WORKSPACE</div>
            <h1>{authMode === "signin" ? "Welcome back" : "Create your account"}</h1>
            <p className="muted">Sign in to continue to DEHIAGPT.</p>
            <form onSubmit={handleAuth}>
              <label>Email address<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></label>
              <label>Password<input type="password" autoComplete={authMode === "signin" ? "current-password" : "new-password"} minLength={8} required value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 8 characters" /></label>
              <button className="primary-button" disabled={authBusy}>{authBusy ? "Please wait…" : authMode === "signin" ? "Sign in" : "Create account"}</button>
            </form>
            <div className="switch-auth">{authMode === "signin" ? "New to DEHIAGPT?" : "Already registered?"} <button onClick={() => { setAuthMode(authMode === "signin" ? "signup" : "signin"); setAuthMessage(""); setError(""); }}>{authMode === "signin" ? "Create an account" : "Sign in"}</button></div>
            {authMessage && <p className="notice">{authMessage}</p>}{error && <p className="error">{error}</p>}
          </div>
          <div className="auth-footer">DEHIAGPT · A BINBAWY TECH UG product</div>
        </section>
      ) : (
        <div className="workspace-frame">
          <aside className="sidebar">
            <div className="sidebar-brand"><div className="brand-mark">D</div><span className="brand-word">DEHIA<span>GPT</span></span></div>
            <button className="new-chat" onClick={newChat}><span>＋</span> New Chat</button>
            <div className="sidebar-section-label">RECENT</div>
            <div className="recent-list">
              {recentPrompts.length ? recentPrompts.map((item, i) => <button key={i} className="recent-item" onClick={() => setDraft(item.content)} title={item.content}>{item.content}</button>) : <div className="recent-empty">Your recent chats will appear here.</div>}
            </div>
            <div className="sidebar-links">
              <button onClick={() => setActivePanel(activePanel === "settings" ? "" : "settings")}>⚙ <span>Settings</span></button>
              <button onClick={() => setActivePanel(activePanel === "help" ? "" : "help")}>ⓘ <span>Help & Updates</span></button>
            </div>
            <div className="upgrade-card"><div className="upgrade-title">◇ <span>DEHIAGPT Pro</span></div><p>More capability for focused work. Subscription plans are coming soon.</p><span className="coming-soon">COMING SOON</span></div>
            <div className="sidebar-profile"><div className="profile-avatar">{(session.user.email || "U").slice(0,1).toUpperCase()}</div><div className="profile-details"><strong>{session.user.email?.split("@")[0] || "User"}</strong><small>{session.user.email}</small></div><button className="profile-menu" onClick={signOut} title="Sign out">↗</button></div>
          </aside>

          <section className="main-panel">
            <div className="main-topbar">
              <div className="model-wrap"><button className="model-select" onClick={() => setShowModelMenu(!showModelMenu)}>{modelLabel}<span>⌄</span></button>
                {showModelMenu && <div className="floating-menu"><div className="menu-caption">ACTIVE MODEL</div><button onClick={() => { setModelLabel("DEHIAGPT"); setShowModelMenu(false); }}>DEHIAGPT <small>Configured AI provider</small></button></div>}
              </div>
              <div className="more-wrap"><button className="more-button" onClick={() => setShowMoreMenu(!showMoreMenu)}>•••</button>{showMoreMenu && <div className="floating-menu more-menu"><button onClick={() => { newChat(); setShowMoreMenu(false); }}>Start a new chat</button><button onClick={() => { setShowMoreMenu(false); signOut(); }}>Sign out</button></div>}</div>
            </div>

            {activePanel ? (
              <div className="info-panel"><div className="eyebrow">{activePanel === "settings" ? "PREFERENCES" : "SUPPORT"}</div><h2>{activePanel === "settings" ? "Settings" : "Help & Updates"}</h2>
                {activePanel === "settings" ? <p>Your account is signed in as <strong>{session.user.email}</strong>. Model credentials and deployment configuration are managed securely by the application owner.</p> : <p>DEHIAGPT Web is in preview. Send a message to start a conversation. Browser edition features are separate from the desktop coding tools.</p>}
                <button className="secondary-button" onClick={() => setActivePanel("")}>Back to chat</button>
              </div>
            ) : messages.length === 0 ? (
              <div className="welcome-screen">
                <div className="welcome-center"><div className="orb">✦</div><h1>Welcome to your AI co-pilot</h1><p>I am DEHIAGPT. Ask me to write code, plan a project, or explore an idea.</p>
                  <div className="prompt-cards">{prompts.map(item => <button className="prompt-card" key={item.title} onClick={() => setDraft(item.text)}><span className="prompt-icon">{item.icon}</span><strong>{item.title}</strong><small>“{item.text}”</small></button>)}</div>
                </div>
              </div>
            ) : (
              <div className="conversation">
                {messages.map((message, index) => <article className={`message ${message.role}`} key={index}><div className="message-avatar">{message.role === "assistant" ? "D" : (session.user.email || "U").slice(0,1).toUpperCase()}</div><div><div className="message-role">{message.role === "assistant" ? "DEHIAGPT" : "YOU"}</div><p>{message.content}</p></div></article>)}
                {sending && <article className="message assistant"><div className="message-avatar">D</div><div><div className="message-role">DEHIAGPT</div><p className="typing">Thinking<span>.</span><span>.</span><span>.</span></p></div></article>}
              </div>
            )}

            <div className="composer-dock">
              {attachments.length > 0 && <div className="attachment-list">{attachments.map((file, i) => <span key={i}>{file.name}<button onClick={() => setAttachments(a => a.filter((_, n) => n !== i))}>×</button></span>)}</div>}
              <form className="composer" onSubmit={sendMessage}>
                <textarea value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }} placeholder="Send a message or drop a file…" rows={2} />
                <div className="composer-footer">
                  <div className="composer-tools"><button type="button" onClick={() => fileRef.current?.click()}>⌁ <span>Files</span></button><input ref={fileRef} type="file" multiple hidden onChange={e => setAttachments(Array.from(e.target.files || []).map(f => ({ name: f.name })))} /><button type="button" className="tool-disabled" title="Image input will be enabled in a later release">▧ <span>Images</span></button><button type="button" className="tool-disabled" title="Reasoning controls are coming soon">✧ <span>Reasoning</span></button></div>
                  <button className="send-button" disabled={!canSend} aria-label="Send message">{sending ? "…" : "➤"}</button>
                </div>
              </form>
              <p className="privacy-note">DEHIAGPT can make mistakes. Check important information before using it.</p>
              {error && <p className="error inline-error">{error}</p>}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

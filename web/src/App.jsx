import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabase.js";
import AuthModal from "./AuthModal.jsx";
import ProviderManager from "./ProviderManager.jsx";
import UserSettings from "./UserSettings.jsx";
import {
  Activity, ArrowDown, ArrowUp, Atom, AudioLines, Check, ChevronDown, ChevronLeft,
  CircleHelp, Code2, Command, FileText, Globe2, Menu, MessageSquarePlus, MoreHorizontal,
  Paperclip, PanelLeftClose, Plus, Search, Settings2, ShieldCheck, Sparkles, Sun,
  Moon, Upload, X, Zap
} from "lucide-react";

const starterPrompts = [
  { icon: Code2, title: "Build something", text: "Help me plan and build a web application" },
  { icon: FileText, title: "Write and refine", text: "Help me write, edit, or improve a document" },
  { icon: Atom, title: "Explore an idea", text: "Explain a difficult concept with examples" },
  { icon: Globe2, title: "Research a topic", text: "Research a topic and organise the findings" }
];

export default function App() {
  const [sidebar, setSidebar] = useState(true);
  const [dark, setDark] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState([]);
  const [modelMenu, setModelMenu] = useState(false);
  const [activeModel, setActiveModel] = useState("Choose model");
  const [activeModelId, setActiveModelId] = useState("");
  const [models, setModels] = useState([]);
  const [chatBusy, setChatBusy] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState("models");
  const [notice, setNotice] = useState("Web workspace preview · Connect the hosted account service to enable chat");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [session, setSession] = useState(null);
  const [showAuth, setShowAuth] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => authListener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const meta = session?.user?.user_metadata || {};
    if (meta.theme) setDark(meta.theme === "dark");
    if (meta.default_model_id) setActiveModelId(meta.default_model_id);
  }, [session?.user?.id]);

  useEffect(() => {
    const selected = models.find(model => model.id === activeModelId);
    if (selected) setActiveModel(selected.display_name);
  }, [models, activeModelId]);

  useEffect(() => {
    const handler = event => { event.preventDefault(); setInstallPrompt(event); };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const canSend = prompt.trim().length > 0 && !chatBusy;
  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    return hour < 12 ? "Good morning." : hour < 18 ? "Good afternoon." : "Good evening.";
  }, []);

  async function installApp() {
    if (!installPrompt) {
      setNotice("In Chrome, open the browser menu and choose Install DEHIAGPT or Add to Home screen.");
      return;
    }
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }

  async function sendMessage(text = prompt) {
    const value = text.trim();
    if (!value || chatBusy) return;
    if (!session) { setShowAuth(true); setNotice("Sign in before sending messages to a hosted model."); return; }
    if (!activeModelId) { setShowSettings(true); setNotice("Add a provider and model, then select it before chatting."); return; }
    const nextMessages = [...messages, { role: "user", content: value }];
    setMessages(nextMessages);
    setPrompt("");
    setChatBusy(true);
    setNotice("Sending your request to the selected provider…");
    try {
      const { data } = await supabase.auth.getSession();
      const response = await fetch(import.meta.env.VITE_SUPABASE_URL + "/functions/v1/dehiagpt-api?action=chat", {
        method: "POST",
        headers: {
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          Authorization: "Bearer " + data.session.access_token,
          "Content-Type": "application/json"
        },
        const selectedModel = models.find(model => model.id === activeModelId);
        body: JSON.stringify({
          model_id: selectedModel?.is_free ? selectedModel.model_id : activeModelId,
          ...(selectedModel?.is_free ? { provider_id: selectedModel.provider_id } : {}),
          messages: nextMessages
        })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || ("Model request failed (" + response.status + ")"));
      const answer = payload.choices?.[0]?.message?.content || payload.output_text || (Array.isArray(payload.content) ? payload.content.filter(block => block?.type === "text").map(block => block.text).join("\n") : "") || "The provider returned no text response.";
      setMessages(old => [...old, { role: "assistant", content: answer }]);
      setNotice("Response received from " + activeModel + ".");
    } catch (error) {
      setMessages(old => [...old, { role: "assistant", content: "Request failed: " + error.message }]);
      setNotice("The hosted model request failed. Check provider configuration and try again.");
    } finally { setChatBusy(false); }
  }

  return <div className={dark ? "app dark" : "app"}>
    {sidebar && <aside className="sidebar">
      <div className="sidebar-top">
        <a className="brand" href="/" aria-label="DEHIAGPT home"><span className="brand-mark">D</span><span>DEHIA<span className="brand-light">GPT</span></span></a>
        <button className="icon-btn subtle" onClick={() => setSidebar(false)} aria-label="Collapse sidebar"><PanelLeftClose size={18}/></button>
      </div>
      <button className="new-chat" onClick={() => setMessages([])}><MessageSquarePlus size={17}/> New chat <span className="shortcut">⌘ K</span></button>
      <div className="side-links">
        <button><Search size={17}/> Search</button>
        <button onClick={() => setShowSettings(true)}><Settings2 size={17}/> Models & settings</button>
      </div>
      <div className="side-section">
        <div className="side-label">YOUR WORKSPACE</div>
        <button className="side-item"><MessageSquarePlus size={16}/> Chats</button>
        <button className="side-item"><FileText size={16}/> Projects <span className="soon">Soon</span></button>
        <button className="side-item"><Activity size={16}/> Artifacts <span className="soon">Soon</span></button>
      </div>
      <div className="side-spacer"/>
      <div className="plan-card">
        <div className="plan-icon"><ShieldCheck size={17}/></div>
        <div><strong>Bring your own models</strong><p>Connect a provider after secure account setup is ready.</p></div>
        <button className="text-arrow" onClick={() => setShowSettings(true)}>Set up</button>
      </div>
      <button className="account-row" onClick={() => setShowSettings(true)}>
        <span className="avatar">B</span><span className="account-copy"><strong>{session?.user?.email || "DEHIAGPT account"}</strong><small>{session ? "Signed in · Workspace sync" : "Sign in to sync your workspace"}</small></span><MoreHorizontal size={18}/>
      </button>
    </aside>}

    <main className="main">
      <header className="topbar">
        <div className="top-left">
          {!sidebar && <button className="icon-btn" onClick={() => setSidebar(true)} aria-label="Open sidebar"><Menu size={19}/></button>}
          <button className="workspace-switch" onClick={() => setModelMenu(!modelMenu)}>DEHIAGPT <ChevronDown size={15}/></button>
          <span className="top-divider">/</span>
          <span className="top-context">New conversation</span>
        </div>
        <div className="top-actions">
          <button className="icon-btn" onClick={() => setDark(!dark)} aria-label="Toggle theme">{dark ? <Sun size={18}/> : <Moon size={18}/>}</button>
          <button className="install-btn" onClick={installApp}><Upload size={15}/> Install app</button>
          <button className="sign-in" onClick={() => session ? supabase?.auth.signOut() : setShowAuth(true)}>{session ? "Sign out" : "Sign in"}</button>
        </div>
      </header>

      <section className="conversation">
        {messages.length === 0 ? <div className="welcome">
          <div className="welcome-mark"><Sparkles size={21}/></div>
          <div className="eyebrow">YOUR AI WORKSPACE</div>
          <h1>{greeting}<br/><span>What are we working on?</span></h1>
          <p className="welcome-sub">A clear space to think, create, research, and build.<br className="desktop-break"/> Choose your model and get to work.</p>
          <div className="prompt-grid">
            {starterPrompts.map(({icon: Icon, title, text}) => <button className="prompt-card" key={title} onClick={() => setPrompt(text)}><span className="prompt-icon"><Icon size={18}/></span><strong>{title}</strong><span>{text}</span></button>)}
          </div>
        </div> : <div className="messages">
          {messages.map((message, index) => <div className="message user-message" key={index}><div className="message-avatar">B</div><div><div className="message-author">{message.role === "user" ? "You" : activeModel}</div><p>{message.content}</p></div></div>)}
          {chatBusy && <div className="connect-hint"><Sparkles size={18}/><div><strong>Generating response…</strong><p>Waiting for the selected hosted model.</p></div></div>}
        </div>}
      </section>

      <div className="composer-wrap">
        <div className="composer">
          <textarea value={prompt} onChange={e => setPrompt(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }}} placeholder="Message DEHIAGPT…" rows={1}/>
          <div className="composer-bottom">
            <div className="composer-tools">
              <button className="tool-btn" onClick={() => setNotice("File attachments will be available after cloud storage is connected.")}><Plus size={17}/><span>Attach</span></button>
              <div className="model-wrap">
                <button className="model-select" onClick={() => setModelMenu(!modelMenu)}><Sparkles size={14}/>{activeModel}<ChevronDown size={14}/></button>
                {modelMenu && <div className="model-menu"><div className="menu-heading">MODEL LIBRARY</div>{models.length ? models.map(model => <button key={model.id} className="menu-add" style={{justifyContent:"flex-start",marginBottom:5,background:activeModelId===model.id?"var(--soft)":"var(--panel)"}} onClick={()=>{setActiveModelId(model.id);setActiveModel(model.display_name);setModelMenu(false);}}><Atom size={14}/>{model.display_name}</button>) : <div className="empty-model"><Atom size={20}/><strong>No models connected</strong><span>Add an API provider and model ID to your library.</span></div>}<button className="menu-add" onClick={() => {setModelMenu(false);setShowSettings(true);}}><Plus size={15}/> Manage providers and models</button></div>}
              </div>
            </div>
            <button className="send-btn" disabled={!canSend} onClick={() => sendMessage()} aria-label="Send message"><ArrowUp size={18}/></button>
          </div>
        </div>
        <div className="composer-foot"><span><ShieldCheck size={12}/> Provider keys are sent to the encrypted hosted vault</span><span>DEHIAGPT can make mistakes. Verify important information.</span></div>
      </div>
      <div className="status-line"><span className="status-dot"/>{notice}</div>
    </main>

    {showAuth && <AuthModal onClose={() => setShowAuth(false)} onSuccess={() => { setShowAuth(false); setNotice("Signed in. Secure provider vault setup is the next step."); }} />}

    {showSettings && <div className="modal-backdrop" onMouseDown={e => {if(e.target===e.currentTarget)setShowSettings(false);}}>
      <section className="settings-modal" style={{maxHeight:"88vh",overflowY:"auto"}}>
        <div className="modal-head"><div><div className="eyebrow">WORKSPACE SETTINGS</div><h2>Settings</h2></div><button className="icon-btn" onClick={() => setShowSettings(false)}><X size={19}/></button></div>
        <div style={{display:"flex",gap:6,borderBottom:"1px solid var(--line)",padding:"14px 0 10px",marginBottom:12}}>
          <button className={settingsTab==="models"?"menu-add":"icon-btn"} style={settingsTab==="models"?{flex:1}: {flex:1,fontSize:11}} onClick={()=>setSettingsTab("models")}>Models & keys</button>
          <button className={settingsTab==="general"?"menu-add":"icon-btn"} style={settingsTab==="general"?{flex:1}:{flex:1,fontSize:11}} onClick={()=>setSettingsTab("general")}>Personalisation</button>
        </div>
        {!session ? <><p className="modal-intro">Sign in to manage your account and encrypted provider vault.</p><button className="primary-wide" onClick={()=>{setShowSettings(false);setShowAuth(true);}}>Sign in</button></> :
          settingsTab==="models" ? <ProviderManager onModelsChange={setModels}/> :
          <UserSettings session={session} models={models} dark={dark} onThemeChange={setDark} onModelChange={id=>{setActiveModelId(id);const found=models.find(m=>m.id===id);setActiveModel(found?.display_name || "Choose model");}} />
        }
      </section>
    </div>}
  </div>;
}
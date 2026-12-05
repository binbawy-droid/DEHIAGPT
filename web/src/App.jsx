import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabase.js";
import AuthModal from "./AuthModal.jsx";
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
  const [activeModel, setActiveModel] = useState("Add your model");
  const [installPrompt, setInstallPrompt] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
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
    const handler = event => { event.preventDefault(); setInstallPrompt(event); };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const canSend = prompt.trim().length > 0;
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

  function sendMessage(text = prompt) {
    const value = text.trim();
    if (!value) return;
    setMessages(old => [...old, { role: "user", content: value }]);
    setPrompt("");
    setNotice("Your message is ready. Sign in and connect a model provider to enable hosted AI responses.");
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
          {messages.map((message, index) => <div className="message user-message" key={index}><div className="message-avatar">B</div><div><div className="message-author">You</div><p>{message.content}</p></div></div>)}
          <div className="connect-hint"><Sparkles size={18}/><div><strong>Connect your model to continue</strong><p>Your message is saved in this conversation view. Sign in and add an API provider to receive an AI response.</p><button onClick={() => setShowSettings(true)}>Configure models <ArrowUp size={14}/></button></div></div>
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
                {modelMenu && <div className="model-menu"><div className="menu-heading">MODEL LIBRARY</div><div className="empty-model"><Atom size={20}/><strong>No models connected</strong><span>Add an API provider to see its models here.</span></div><button className="menu-add" onClick={() => {setModelMenu(false);setShowSettings(true);}}><Plus size={15}/> Add provider or model</button></div>}
              </div>
            </div>
            <button className="send-btn" disabled={!canSend} onClick={() => sendMessage()} aria-label="Send message"><ArrowUp size={18}/></button>
          </div>
        </div>
        <div className="composer-foot"><span><ShieldCheck size={12}/> Preview mode · Do not enter API keys yet</span><span>DEHIAGPT can make mistakes. Verify important information.</span></div>
      </div>
      <div className="status-line"><span className="status-dot"/>{notice}</div>
    </main>

    {showAuth && <AuthModal onClose={() => setShowAuth(false)} onSuccess={() => { setShowAuth(false); setNotice("Signed in. Secure provider vault setup is the next step."); }} />}

    {showSettings && <div className="modal-backdrop" onMouseDown={e => {if(e.target===e.currentTarget)setShowSettings(false);}}>
      <section className="settings-modal">
        <div className="modal-head"><div><div className="eyebrow">WORKSPACE SETTINGS</div><h2>Connect your models</h2></div><button className="icon-btn" onClick={() => setShowSettings(false)}><X size={19}/></button></div>
        <p className="modal-intro">Sign in to sync your workspace, then add API keys from the providers you use. DEHIAGPT is designed around bring-your-own-key access.</p>
        <div className="settings-row"><span className="settings-symbol"><ShieldCheck size={18}/></span><div><strong>Encrypted key vault</strong><p>Account-isolated encrypted storage is part of the hosted backend setup.</p></div><span className="tag pending">Backend setup</span></div>
        <div className="settings-row"><span className="settings-symbol"><Zap size={18}/></span><div><strong>Custom model providers</strong><p>OpenAI-compatible endpoints and manually entered model IDs.</p></div><span className="tag pending">Coming next</span></div>
        <div className="settings-row"><span className="settings-symbol"><Globe2 size={18}/></span><div><strong>Use on every device</strong><p>Browser, installed PWA, and desktop app will share one account.</p></div><span className="tag pending">Coming next</span></div>
        <button className="primary-wide" onClick={() => {setShowSettings(false);setNotice("Account authentication is the next hosted integration milestone.");}}>Continue</button>
        <div className="security-note"><ShieldCheck size={14}/> Secure key storage is not active in this preview. Do not enter API keys until the encrypted vault is connected.</div>
      </section>
    </div>}
  </div>;
}
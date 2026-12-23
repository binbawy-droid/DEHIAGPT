import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import "./web-runtime.js";
import { supabase, cloudConfigured } from "./cloud.js";
import { createRoot } from "react-dom/client";
import "./app.css";
import "./plugin-controls.css";
import { PluginSelector } from "./PluginSelector.jsx";
import { PluginStatusBadge } from "./PluginStatusBadge.jsx";
import { AgentStatus } from "./AgentStatus.jsx";
import { MemoryBrowser } from "./MemoryBrowser.jsx";

const MessageItem = lazy(() => import("./MessageItem.jsx"));

function App() {
  const isDesktop = window.location.protocol === "file:";
  const [project,setProject]=useState("NewProject"),[projects,setProjects]=useState([]);
  const [messages,setMessages]=useState([]),[chats,setChats]=useState([]),[chatId,setChatId]=useState(null);
  const [providers,setProviders]=useState([]),[keys,setKeys]=useState({}),[models,setModels]=useState([]),[model,setModel]=useState("");
  const [prompt,setPrompt]=useState(""),[busy,setBusy]=useState(false),[status,setStatus]=useState("Starting…");
  const [attachments,setAttachments]=useState([]),[enabledPlugins,setEnabledPlugins]=useState(["web_search","read_url","run_python","remember_research","recall_research"]),[pluginActivity,setPluginActivity]=useState(""),[pluginState,setPluginState]=useState(null);
  const [gateway,setGateway]=useState(""),[connected,setConnected]=useState(false),[route,setRoute]=useState("");
  const [showFiles,setShowFiles]=useState(false),[files,setFiles]=useState([]),[file,setFile]=useState(""),[fileText,setFileText]=useState("");
  const [folderPath,setFolderPath]=useState("."),[fileBusy,setFileBusy]=useState(false);
  const [showGit,setShowGit]=useState(false),[gitInfo,setGitInfo]=useState(null),[gitDiff,setGitDiff]=useState(""),[gitMessage,setGitMessage]=useState("Update project"),[gitBusy,setGitBusy]=useState(false),[gitError,setGitError]=useState("");
  const [showMemory,setShowMemory]=useState(false),[memoryRefreshKey,setMemoryRefreshKey]=useState(0),[pdfBusy,setPdfBusy]=useState(false);
  const [showProviders,setShowProviders]=useState(false),[developerMode,setDeveloperMode]=useState(false),[template,setTemplate]=useState("google"),[pName,setPName]=useState("Google AI (Gemini)"),[base,setBase]=useState("https://generativelanguage.googleapis.com/v1beta/openai"),[apiKey,setApiKey]=useState(""),[modelLines,setModelLines]=useState(""),[providerStatus,setProviderStatus]=useState(isDesktop?"Gemini requests use Google-hosted inference. API keys are encrypted by Windows secure storage.":"Cloud provider keys are encrypted server-side before storage.");
  const [showAgents,setShowAgents]=useState(false),[agentStatuses,setAgentStatuses]=useState({}),[agentBusy,setAgentBusy]=useState(""),[agentOutput,setAgentOutput]=useState("");
  const [meshyKey,setMeshyKey]=useState(""),[exaKey,setExaKey]=useState(""),[tavilyKey,setTavilyKey]=useState("");
  const [showStudio,setShowStudio]=useState(false),[studioDescription,setStudioDescription]=useState(""),[studioWith3D,setStudioWith3D]=useState(false),[studioBusy,setStudioBusy]=useState(false),[studioStatus,setStudioStatus]=useState("Ready."),[studioResult,setStudioResult]=useState(null);
  const [showBotRunner,setShowBotRunner]=useState(false),[botCommand,setBotCommand]=useState("npm run dev"),[botLogs,setBotLogs]=useState("Bot runner ready. Commands require Windows approval.\\n"),[botRunning,setBotRunning]=useState(false);
  const [botProfiles,setBotProfiles]=useState([]),[botProfileName,setBotProfileName]=useState(""),[botProfileCategory,setBotProfileCategory]=useState("Development");
  const [authUser,setAuthUser]=useState(null),[authBusy,setAuthBusy]=useState(false),[authMessage,setAuthMessage]=useState("");
  const [vaultReady,setVaultReady]=useState(null),[vaultReason,setVaultReason]=useState("");
  const endRef=useRef(null);
  const latest=useRef({chatId,chats});
  latest.current={chatId,chats};

  async function refreshModels(list=providers,keyMap=keys) {
    const out=[];
    for(const p of [...list].sort((a,b)=>(a.id==="google"?-1:b.id==="google"?1:0))) {
      if(!keyMap[p.id]&&!p.configured) continue;
      let ms=p.models||[];
      ms.forEach(m=>{if(m?.id&&!out.some(x=>x.value===p.id+":"+m.id))out.push({value:p.id+":"+m.id,label:p.name+" — "+(m.name||m.id)});});
    }
    setModels(out);setModel(old=>out.some(x=>x.value===old)?old:(out[0]?.value||""));
    setStatus(out.length+" models available");
  }
  async function refreshProviders() {
    const ps=await window.cyberspace.listProviders(),ks=await window.ai.getConfiguredKeys(),st=await window.cyberspace.status();
    setProviders(ps);setKeys(ks);setConnected(st.keyConfigured);setEnabledPlugins(old=>{const next=new Set(old);if(ks.exa)next.add("exa_search");if(ks.tavily)next.add("tavily_search");return [...next];});await refreshModels(ps,ks);
  }
  async function loadFiles(p=project, folder="."){try{setFiles(await window.cyberspace.listFiles(p,folder));}catch(e){setStatus(e.message);}}
  async function saveHistory(id=chatId,items=messages) {
    if(!id)return;
    const next=[...latest.current.chats],entry={id,title:items.find(x=>x.role==="user")?.content?.slice(0,42)||"New chat",messages:items.map(message=>({...message,id:message.id||crypto.randomUUID()}))};
    const i=next.findIndex(x=>x.id===id);if(i>=0)next[i]=entry;else next.unshift(entry);
    const trimmed=next.slice(0,40);setChats(trimmed);try{await window.cyberspace.saveChats(trimmed);}catch(e){setStatus("Chat history save failed: "+e.message);}
  }
  useEffect(()=>{endRef.current?.scrollIntoView({behavior:"smooth"});},[messages]);
  useEffect(()=>{
    window.cyberspace.onChunk(chunk=>setMessages(old=>{const a=[...old],last=a[a.length-1];if(last?.role==="assistant"&&last.streaming)a[a.length-1]={...last,content:last.content+chunk};else a.push({id:crypto.randomUUID(),role:"assistant",content:chunk,streaming:true});return a;}));
    window.cyberspace.onInfo(info=>{setRoute("Routed via: "+(info?.routedVia||"router"));setConnected(true);});
    window.cyberspace.onPluginStart(info=>{setPluginState(info);setPluginActivity("Running "+info.name+"…");});
    window.cyberspace.onPluginEnd(info=>{setPluginState(null);setPluginActivity(info.name+" completed");});
    window.cyberspace.onHistory(h=>setMessages(h.filter(x=>["user","assistant"].includes(x.role)).map(x=>({role:x.role,content:x.content||""}))));
    window.cyberspace.onDone(()=>{setBusy(false);setPluginState(null);setStatus("Ready");setMessages(old=>{const final=old.map(x=>({...x,streaming:false}));setTimeout(()=>saveHistory(latest.current.chatId,final),0);return final;});});
    window.cyberspace.onError(err=>{setBusy(false);setPluginState(null);setStatus("Request failed");setMessages(old=>[...old,{role:"assistant",content:"Error: "+err}]);});
    window.cyberspace.onWorkspaceRefresh(()=>loadFiles());
    window.cyberspace.onStudioStatus(value=>setStudioStatus(value));
    const removeBotLog=window.cyberspace.onBotLog(value=>{setBotLogs(old=>(old+value).slice(-50000));if(String(value).includes("Process exited")||String(value).includes("Process error"))setBotRunning(false);});
    (async()=>{
      try {
        const [st, ps, history, profiles] = await Promise.all([
          window.cyberspace.status(),
          window.cyberspace.listProjects(),
          window.cyberspace.loadChats(),
          window.cyberspace.loadBotLibrary()
        ]);
        setGateway(st.apiUrl);
        setConnected(st.keyConfigured);
        setVaultReady(typeof st.vaultConfigured==="boolean"?st.vaultConfigured:null);
        setVaultReason(st.vaultReason||"");
        if (!st.keyConfigured) setStatus("Ready · Add a provider key to start chatting.");
        const active = ps.includes("NewProject") ? "NewProject" : ps[0];
        setProjects(ps);
        setProject(active || "NewProject");
        setChats(history || []);
        setBotProfiles(profiles || []);
        if (active) window.cyberspace.listFiles(active, ".").then(setFiles).catch(() => {});
        refreshProviders().catch(error => setStatus("Provider check failed: " + error.message));
        window.cyberspace.detectEnvironment().then(env => {
          const found = [env.python, env.ollama, env.agents?.claude, env.agents?.codex, env.agents?.gemini, env.agents?.opencode].filter(Boolean);
          if (found.length) setStatus(old => old.startsWith("Ready") ? "Ready · Existing tools detected: " + found.join(" · ") : old);
        }).catch(() => {});
      } catch (e) {
        setStatus("Startup warning: " + e.message);
      }
    })();
  },[]);
  useEffect(()=>{
    if(!supabase)return;
    let active=true;
    const applySession=async session=>{
      if(!active)return;
      const user=session?.user||null;
      setAuthUser(user);
      if(user){
        setAuthMessage("Signed in. Loading your cloud workspace…");
        try{
          const history=await window.cyberspace.loadChats();
          if(!active)return;
          setChats(history||[]);
          setChatId(null);
          setMessages([]);
          await refreshProviders();
          setAuthMessage("Cloud sync is active for "+(user.email||"your account")+".");
        }catch(error){if(active)setAuthMessage("Cloud sync could not load: "+error.message);}
      }else{
        setAuthMessage("");
        setChats([]);
        setChatId(null);
        setMessages([]);
        setProviders([]);
        setModels([]);
        setConnected(false);
        setKeys({});
      }
    };
    supabase.auth.getSession().then(({data,error})=>{
      if(error){setAuthMessage(error.message);return;}
      applySession(data.session);
    }).catch(error=>setAuthMessage(error.message));
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
      if(event==="SIGNED_IN")Promise.resolve().then(()=>applySession(session));
      else if(event==="SIGNED_OUT")Promise.resolve().then(()=>applySession(null));
      else if(session?.user)setAuthUser(session.user);
    });
    return ()=>{active=false;subscription.unsubscribe();};
  },[]);
  async function signInWithGoogle(){
    if(!supabase||window.location.protocol==="file:")return;
    setAuthBusy(true);setAuthMessage("Opening Google sign-in…");
    try{
      const {error}=await supabase.auth.signInWithOAuth({
        provider:"google",
        options:{
          redirectTo:window.location.origin,
          queryParams:{access_type:"offline",prompt:"select_account"},
        },
      });
      if(error)throw error;
    }catch(error){setAuthMessage("Google sign-in failed: "+error.message);setAuthBusy(false);}
  }
  async function signOutCloud(){
    if(!supabase)return;
    setAuthBusy(true);
    try{const {error}=await supabase.auth.signOut();if(error)throw error;setAuthMessage("Signed out. Local desktop data is unchanged.");}
    catch(error){setAuthMessage("Sign-out failed: "+error.message);}
    finally{setAuthBusy(false);}
  }
  async function attachFiles(){try{const selected=await window.cyberspace.openFiles();if(!selected.length)return;setAttachments(old=>[...old,...selected.filter(x=>!old.some(y=>y.path===x.path))]);setStatus(selected.length+" file(s) selected");}catch(e){setStatus("File selection failed: "+e.message);}}
  async function ingestPdf(){
    if(pdfBusy)return;
    setPdfBusy(true);
    try{
      const files=await window.cyberspace.openPdf();
      if(!files.length){setStatus("PDF selection cancelled.");return;}
      let succeeded=0,failed=0,totalCharacters=0;
      for(let i=0;i<files.length;i++){
        const filePath=files[i];
        setStatus("Indexing PDF "+(i+1)+" of "+files.length+": "+filePath.split(/[\\\\/]/).pop());
        try{
          const result=await window.cyberspace.ingestPdf(filePath);
          if(result.ok){succeeded++;totalCharacters+=result.characters||0;}
          else{failed++;setStatus(result.message||("Could not index "+filePath));}
        }catch(error){failed++;setStatus("Failed: "+filePath+" — "+error.message);}
      }
      if(succeeded)setMemoryRefreshKey(x=>x+1);
      setStatus("PDF import finished: "+succeeded+" indexed, "+failed+" failed. "+totalCharacters.toLocaleString()+" characters extracted.");
    }catch(e){setStatus("PDF selection failed: "+e.message);}
    finally{setPdfBusy(false);}
  }
  function send(){const text=prompt.trim();if((!text&&!attachments.some(x=>x.content))||busy)return;if(!model){setStatus("Add a provider key and select a model.");return;}const [providerId,...rest]=model.split(":");const id=chatId||crypto.randomUUID();setChatId(id);const fileContext=attachments.filter(x=>typeof x.content==="string").map(x=>"ATTACHED FILE: "+x.name+"\\n"+x.content).join("\\n\\n");const errors=attachments.filter(x=>x.error).map(x=>x.name+": "+x.error);const fullText=[text,fileContext,errors.length?"Files not attached: "+errors.join("; "):""].filter(Boolean).join("\\n\\n");const next=[...messages,{id:crypto.randomUUID(),role:"user",content:fullText}];setMessages(next);setPrompt("");setAttachments([]);setBusy(true);setStatus("Generating…");window.cyberspace.sendChat({providerId,model:rest.join(":")||"auto",messages:next,project,enabledPlugins});}
  async function newChat(){if(chatId&&messages.length)await saveHistory();setChatId(crypto.randomUUID());setMessages([]);setStatus("New chat");}
  async function createProject(){const name=window.prompt("New project folder name:");if(!name)return;try{const p=await window.cyberspace.createProject(name);setProjects(await window.cyberspace.listProjects());setProject(p);setFolderPath(".");setFile("");setFileText("");await loadFiles(p,".");setStatus("Created "+p);}catch(e){setStatus(e.message);}}
  async function openFile(path){try{setFileText(await window.cyberspace.readFile(project,path));setFile(path);setStatus("Opened "+path);}catch(e){setStatus(e.message);}}
  async function openFolder(path){setFolderPath(path);setFile("");setFileText("");await loadFiles(project,path);}
  async function goFolderUp(){const parent=folderPath.split("/").slice(0,-1).join("/")||".";setFolderPath(parent);setFile("");setFileText("");await loadFiles(project,parent);}
  async function createWorkspaceItem(kind){const name=window.prompt(kind==="directory"?"New folder name:":"New file name:");if(!name)return;setFileBusy(true);try{const item=await window.cyberspace.createWorkspaceItem(project,folderPath,name,kind);await loadFiles(project,folderPath);if(kind==="file")await openFile(item.path);setStatus("Created "+item.path);}catch(e){setStatus("Could not create item: "+e.message);}finally{setFileBusy(false);}}
  async function deleteCurrentFile(){if(!file)return;setFileBusy(true);try{const result=await window.cyberspace.deleteWorkspaceFile(project,file);if(result.cancelled){setStatus("Deletion cancelled.");return;}setFile("");setFileText("");await loadFiles(project,folderPath);setStatus("Deleted "+result.path);}catch(e){setStatus("Could not delete file: "+e.message);}finally{setFileBusy(false);}}
  async function saveFile(){if(!file)return;setFileBusy(true);try{setStatus(await window.cyberspace.writeFile(project,file,fileText));await loadFiles(project,folderPath);}catch(e){setStatus(e.message);}finally{setFileBusy(false);}}
  const templates={openai:["OpenAI","https://api.openai.com/v1","gpt-4o\ngpt-4o-mini"],anthropic:["Anthropic","https://api.anthropic.com/v1","claude-sonnet-4-5"],google:["Google AI (Gemini)","https://generativelanguage.googleapis.com/v1beta/openai","gemini-2.5-flash"],groq:["Groq","https://api.groq.com/openai/v1","llama-3.3-70b-versatile"],openrouter:["OpenRouter","https://openrouter.ai/api/v1","openrouter/auto"],custom:["Custom provider","",""]};
  function chooseTemplate(t){setTemplate(t);setPName(templates[t][0]);setBase(templates[t][1]);setModelLines(templates[t][2]);setApiKey("");}
  async function saveProvider(test=false){const id=template==="custom"?"custom-"+Date.now():template;try{const p=await window.cyberspace.saveProvider({id,template,name:pName.trim(),baseUrl:base.trim(),apiKey:apiKey.trim(),models:modelLines.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).map(x=>({id:x,name:x}))});setApiKey("");if(test){const r=await window.cyberspace.testProvider(p.id);setProviderStatus("Connection successful. "+r.modelCount+" models detected.");}else setProviderStatus("Saved "+p.name+". Key encrypted.");await refreshProviders();}catch(e){setProviderStatus(e.message);}}
  async function sessionKey(){const k=window.prompt("Paste your Google AI Studio Gemini API key. It will be encrypted on this Windows device.");if(k){try{await window.cyberspace.saveKey("google",k.trim());setConnected(true);setTemplate("google");await refreshProviders();setProviderStatus("Gemini API key saved using Windows secure storage.");}catch(e){setProviderStatus("Could not save Gemini key: "+e.message);}}}
  async function saveMeshyKey(){try{await window.cyberspace.saveKey("meshy",meshyKey.trim());setMeshyKey("");await refreshProviders();setProviderStatus("Meshy API key saved using Windows secure storage.");}catch(e){setProviderStatus("Meshy key save failed: "+e.message);}}
  async function saveExaKey(){try{await window.cyberspace.saveKey("exa",exaKey.trim());setExaKey("");await refreshProviders();setProviderStatus("Exa API key saved using Windows secure storage.");}catch(e){setProviderStatus("Exa key save failed: "+e.message);}}
  async function saveTavilyKey(){try{await window.cyberspace.saveKey("tavily",tavilyKey.trim());setTavilyKey("");await refreshProviders();setProviderStatus("Tavily API key saved using Windows secure storage.");}catch(e){setProviderStatus("Tavily key save failed: "+e.message);}}
  async function generateStudioSite(){if(studioBusy)return;setStudioBusy(true);setStudioResult(null);setStudioStatus("Preparing…");try{const result=await window.cyberspace.generate3DSite({description:studioDescription,with3dModel:studioWith3D});setStudioResult(result);setStudioStatus("Website generated and preview opened.");}catch(e){setStudioStatus("Generation failed: "+e.message);}finally{setStudioBusy(false);}}
  async function startBot(){try{setBotLogs(old=>old+"\\nRequesting Windows approval…\\n");const result=await window.cyberspace.startBot({command:botCommand,cwd:project});if(result.started)setBotRunning(true);else if(result.cancelled)setBotLogs(old=>old+"Launch cancelled.\\n");}catch(e){setBotLogs(old=>old+"Launch failed: "+e.message+"\\n");}}
  async function stopBot(){try{const result=await window.cyberspace.stopBot();if(result.stopped)setBotLogs(old=>old+"\\nStop requested for PID "+result.pid+".\\n");else setBotLogs(old=>old+"\\n"+result.message+"\\n");}catch(e){setBotLogs(old=>old+"\\nStop failed: "+e.message+"\\n");}}
  async function saveBotProfile(){const name=botProfileName.trim();if(!name){setStatus("Enter a name for this bot profile.");return;}try{const item={id:String(Date.now()),name,command:botCommand,project,category:botProfileCategory};const next=[item,...botProfiles].slice(0,100);setBotProfiles(await window.cyberspace.saveBotLibrary(next));setBotProfileName("");setStatus("Saved bot profile: "+name);}catch(e){setStatus("Could not save bot profile: "+e.message);}}
  function loadBotProfile(item){setBotCommand(item.command);setProject(item.project);setBotProfileName(item.name);setShowBotRunner(true);setStatus("Loaded profile: "+item.name+" — review command and start when ready.");}
  async function deleteBotProfile(id){try{const next=botProfiles.filter(x=>x.id!==id);setBotProfiles(await window.cyberspace.saveBotLibrary(next));}catch(e){setStatus(e.message);}}
  async function refreshGit(){setGitBusy(true);setGitError("");try{const info=await window.cyberspace.inspectGit(project);setGitInfo(info);setGitDiff(await window.cyberspace.readGitDiff(project));}catch(e){setGitError(e.message);setGitInfo(null);setGitDiff("");}finally{setGitBusy(false);}}
  async function openGit(){setShowGit(true);await refreshGit();}
  async function createGitCommit(){setGitBusy(true);setGitError("");try{const result=await window.cyberspace.commitGit(project,gitMessage);if(result.cancelled){setGitError(result.output);}else{setGitError(result.output||"Commit created.");await refreshGit();}}catch(e){setGitError(e.message);}finally{setGitBusy(false);}}
  async function openAgents(){setShowAgents(true);setAgentOutput("");try{setAgentStatuses(await window.cyberspace.getCodingAgents());}catch(e){setAgentOutput(e.message);}}
  async function installAgent(id){setAgentBusy(id);setAgentOutput("Starting installer. Confirm the Windows approval dialog…");try{const result=await window.cyberspace.installCodingAgent(id);setAgentOutput(result.cancelled?result.output:result.output||"Installer finished.");setAgentStatuses(await window.cyberspace.getCodingAgents());}catch(e){setAgentOutput("Installation failed: "+e.message);}finally{setAgentBusy("");}}
  return <div className="app-shell">
    <aside className="sidebar"><div className="brand"><div className="brand-mark">D</div><div><strong>DEHIA</strong><small>GPT</small></div></div>
      <button className="new-chat" onClick={newChat}>＋ New chat</button><div className="sidebar-nav"><button className={!showMemory?"selected":""} onClick={()=>setShowMemory(false)}>Chats</button>{isDesktop&&<button className={showMemory?"selected":""} onClick={()=>setShowMemory(true)}>Memory 🧠</button>}</div><div className="section-label">RECENT CHATS</div><div className="chat-history">{chats.map(c=><button key={c.id} className={"history-item "+(c.id===chatId?"active":"")} onClick={()=>{setChatId(c.id);setMessages(c.messages||[]);}}>{c.title||"New chat"}</button>)}</div>
      <div className="sidebar-bottom"><div className="section-label">ACTIVE PROJECT</div><select value={project} onChange={e=>{setProject(e.target.value);setFile("");setFileText("");setFolderPath(".");loadFiles(e.target.value,".");}}>{projects.map(p=><option key={p}>{p}</option>)}</select>{isDesktop&&<button className="subtle-button" onClick={createProject}>＋ New project</button>}<div className="side-note">{isDesktop?"Local workspace · Your files stay on this PC":"Cloud workspace · Sign in to sync chats and providers"}</div></div>
    </aside>
    <main className="main"><header className="topbar"><div><span className="eyebrow">AI SOFTWARE ENGINEERING</span><h1>Workspace</h1></div><div className="top-actions"><span className="connection">{connected?"Connected":"API key missing"}</span><label className="model-picker"><span>Model:</span><select value={model} onChange={e=>setModel(e.target.value)}>{models.map(m=><option key={m.value} value={m.value}>{m.label}</option>)}</select></label>{route&&<span className="route-badge">{route}</span>}{isDesktop&&<button className="secondary" onClick={()=>setDeveloperMode(v=>!v)}>Developer Mode {developerMode?"ON":"OFF"}</button>}<button className="secondary" onClick={()=>setShowProviders(true)}>Providers & API keys</button>{isDesktop&&<button className="secondary" onClick={openAgents}>Coding agents</button>}{isDesktop&&<button className="secondary" onClick={()=>{setShowBotRunner(true);}}>Bot Runner</button>}{isDesktop&&<button className="secondary" onClick={()=>{setShowStudio(true);setStudioStatus("Ready.");}}>3D Website Studio</button>}{isDesktop&&<button className="secondary" onClick={sessionKey}>API KEY</button>}<button className="secondary" onClick={refreshProviders}>Refresh models</button>{isDesktop&&<button className="secondary" onClick={()=>setShowFiles(!showFiles)}>Project files</button>}{isDesktop&&<button className="secondary" onClick={openGit}>Git</button>}{isDesktop&&<button className="secondary" onClick={()=>{setBotCommand("npm run build");setShowBotRunner(true);}}>Test & Build</button>}</div></header>
    {window.location.protocol!=="file:"&&<section className="cloud-auth-bar">
      <div className="cloud-auth-copy"><strong>DEHIAGPT Cloud Sync</strong><span>{!cloudConfigured?"Cloud connection is not configured. Add the Vercel VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY environment variables.":authUser?"Signed in as "+(authUser.email||"Google account")+" · conversations and provider keys sync securely.":"Sign in with Google to sync conversations and encrypted provider keys across devices."}</span>{authMessage&&<small>{authMessage}</small>}{vaultReady===false&&<small className="vault-warning">{vaultReason==="missing"?"Provider key vault is not configured. Add DEHIAGPT_VAULT_MASTER_KEY in Supabase Edge Function secrets.":vaultReason==="invalid"?"Provider key vault secret must be exactly 32 random bytes (64 hexadecimal characters).":"Provider vault status is unavailable. Check the Supabase Edge Function health endpoint."}</small>}{vaultReady===true&&<small className="vault-ready">Server-side provider vault is ready.</small>}</div>
      {cloudConfigured&&(!authUser?<button className="google-signin" disabled={authBusy} onClick={signInWithGoogle}>{authBusy?"Connecting…":"Continue with Google"}</button>:<button className="secondary" disabled={authBusy} onClick={signOutCloud}>Sign out</button>)}
    </section>}
      {developerMode&&<section className="developer-panel" style={{display:"flex",flexDirection:"column",gap:7,padding:"12px 18px",margin:"0 18px 12px",border:"1px solid var(--border)",borderRadius:10,background:"var(--panel)",fontSize:12}}><strong>DEVELOPER MODE · API ROUTING</strong><span>Default provider: Google Gemini</span><span>Endpoint: https://generativelanguage.googleapis.com/v1beta/openai</span><span>Inference: hosted Google API · streaming enabled · local Ollama excluded from chat</span><span>Credential: {keys.google?"Gemini key stored securely on this device":"Gemini API key required — use API KEY or Providers & API keys"}</span><span>Selected model: {model||"No model selected"}</span></section>}\n      <section className="content"><section className="chat-panel"><div className="messages">{messages.length?messages.filter(m=>["user","assistant"].includes(m.role)).map((m,i)=><Suspense key={i} fallback={<article className="message"><div className="body">Loading message renderer…</div></article>}><MessageItem message={m}/></Suspense>):<div className="welcome dehia-welcome"><div className="dehia-orb"><span>✦</span></div><h2>Welcome to your AI coding co-pilot</h2><p>I am DEHIAGPT. Ask me to write code, plan a project, debug an issue, or explore an idea.</p><div className="welcome-cards"><button className="welcome-card" onClick={()=>setPrompt("Explain this code and identify possible bugs: ")}><strong>⌘　Explain this Code</strong><span>Understand a code snippet, trace its logic, and find bugs.</span></button><button className="welcome-card" onClick={()=>setPrompt("Help me plan a software project. Create a practical implementation plan with milestones: ")}><strong>◉　Plan a Project</strong><span>Turn an idea into a clear, achievable development plan.</span></button><button className="welcome-card" onClick={()=>setPrompt("Brainstorm useful software product ideas I can build and sell: ")}><strong>✧　Brainstorm Ideas</strong><span>Explore product ideas, features, and technical approaches.</span></button></div></div>}<div ref={endRef}/></div>
        <div className="composer-wrap"><div className="composer">
          {attachments.length>0&&<div className="attachment-list">{attachments.map((a,i)=><span className="attachment-chip" key={a.path}>{a.name}{a.error?" — "+a.error:""}<button onClick={()=>setAttachments(old=>old.filter((_,n)=>n!==i))} aria-label={"Remove "+a.name}>×</button></span>)}</div>}
          {isDesktop&&<><PluginSelector activePlugins={enabledPlugins} onTogglePlugin={id=>setEnabledPlugins(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id])}/><PluginStatusBadge pluginState={pluginState}/></>}
          <AgentStatus busy={busy}/>
          {pluginActivity&&<div className="plugin-activity">{pluginActivity}</div>}
          <textarea rows="3" value={prompt} onChange={e=>setPrompt(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey))send();}} placeholder="Describe the task. Use Ctrl + Enter to send…"/>
          <div className="composer-footer"><span>{isDesktop?"AI can read and edit files in the active project. Terminal commands require approval.":"Cloud model requests are routed through your connected provider. Sign in to enable account sync."}</span><div className="composer-actions">{isDesktop&&<><button className="secondary" onClick={attachFiles}>＋ Files</button><button className="secondary" onClick={ingestPdf} disabled={pdfBusy}>{pdfBusy?"Indexing…":"＋ Docs"}</button><button className={enabledPlugins.includes("web_search")?"secondary active-tool":"secondary"} onClick={()=>setEnabledPlugins(old=>old.includes("web_search")?old.filter(x=>x!=="web_search"):[...old,"web_search"])}>🌐 Deep Search {enabledPlugins.includes("web_search")?"ON":"OFF"}</button></>}<button className="send-button" disabled={busy} onClick={send}>{busy?"Working…":"Send ↑"}</button></div></div>
        </div><div className="footnote">{isDesktop?"Gemini API requests run on Google servers. Your key stays in Electron main process and is encrypted at rest by Windows secure storage.":"Cloud provider keys are encrypted by the DEHIAGPT server vault and are never sent back to the browser."}</div></div></section>
      {isDesktop&&showMemory&&<aside className="workspace-panel memory-workspace"><MemoryBrowser key={memoryRefreshKey} onClose={()=>setShowMemory(false)}/></aside>}{isDesktop&&showFiles&&<aside className="workspace-panel"><div className="workspace-head"><div><span className="eyebrow">PROJECT EXPLORER</span><h2>{project}</h2><small className="explorer-path">{folderPath==="."?"/":"/"+folderPath}</small></div><button className="icon-button" onClick={()=>setShowFiles(false)}>×</button></div><div className="explorer-toolbar"><button className="secondary" disabled={fileBusy} onClick={()=>createWorkspaceItem("file")}>＋ File</button><button className="secondary" disabled={fileBusy} onClick={()=>createWorkspaceItem("directory")}>＋ Folder</button><button className="secondary" disabled={fileBusy} onClick={()=>loadFiles(project,folderPath)}>Refresh</button></div><div className="file-tree">{folderPath!=="."&&<button className="file-entry folder-up" onClick={goFolderUp}>↰ ..</button>}{files.map(f=><button key={f.path} className={"file-entry "+f.type+(file===f.path?" active":"")} onClick={()=>f.type==="file"?openFile(f.path):openFolder(f.path)}>{f.type==="directory"?"▸ ":"▤ "}{f.name}</button>)}</div><div className="editor-area"><div className="editor-head"><span title={file}>{file||"Select a file"}</span><div className="editor-actions"><button className="secondary" disabled={!file||fileBusy} onClick={deleteCurrentFile}>Delete</button><button className="secondary" disabled={!file||fileBusy} onClick={saveFile}>{fileBusy?"Working…":"Save file"}</button></div></div><textarea value={fileText} onChange={e=>setFileText(e.target.value)} disabled={!file} spellCheck="false" placeholder="Select a file from the explorer or create a new one."/></div></aside>}</section>
      <footer className="statusbar"><span>{status}</span><span>{gateway}</span></footer></main>
    {isDesktop&&showBotRunner&&<div className="modal" role="dialog" aria-modal="true"><div className="agent-dialog bot-dialog"><div className="provider-head"><div><span className="eyebrow">BACKGROUND PROCESS MANAGER</span><h2>Bot Runner</h2><p>Run a development bot or long-running command in the active project.</p></div><button className="icon-button" onClick={()=>setShowBotRunner(false)}>×</button></div><div className="section-label">SAVED BOT LIBRARY</div><div className="bot-library-list">{botProfiles.length?botProfiles.map(item=><div className="bot-profile-row" key={item.id}><div><strong>{item.name}</strong><small>{item.category} · {item.project}</small><code>{item.command}</code></div><div className="bot-profile-actions"><button className="secondary" onClick={()=>loadBotProfile(item)}>Load</button><button className="icon-button" onClick={()=>deleteBotProfile(item.id)} title="Delete profile">×</button></div></div>):<p className="provider-message">No saved launch profiles yet.</p>}</div><label className="studio-prompt-label">Command<input value={botCommand} onChange={e=>setBotCommand(e.target.value)} placeholder="npm run dev"/></label><div className="bot-project">Working directory: <strong>{project}</strong></div><div className="quick-command-row"><span>Quick tasks</span>{[{label:"Build",command:"npm run build"},{label:"Tests",command:"npm test"},{label:"Lint",command:"npm run lint"},{label:"Git status",command:"git status --short --branch"},{label:"Python tests",command:"python -m pytest"}].map(item=><button key={item.label} className="secondary" onClick={()=>setBotCommand(item.command)}>{item.label}</button>)}</div><div className="bot-save-row"><input value={botProfileName} onChange={e=>setBotProfileName(e.target.value)} placeholder="Profile name (e.g. Python trading bot)"/><select value={botProfileCategory} onChange={e=>setBotProfileCategory(e.target.value)}><option>Development</option><option>Trading</option><option>AI Agent</option><option>Website Server</option><option>Automation</option><option>Custom</option></select><button className="secondary" disabled={!botCommand.trim()||!botProfileName.trim()} onClick={saveBotProfile}>Save profile</button></div><div className="provider-actions"><button className="send-button" disabled={botRunning||!botCommand.trim()} onClick={startBot}>Start process</button><button className="secondary" disabled={!botRunning} onClick={stopBot}>Stop process</button><button className="secondary" onClick={()=>setBotLogs("Bot runner log cleared.\\n")}>Clear log</button></div><pre className="bot-log">{botLogs}</pre><p className="provider-message">Each launch requires confirmation in a Windows approval dialog. Commands run with your Windows account permissions. Keep this app open while the process runs.</p></div></div>}
    {isDesktop&&showStudio&&<div className="modal" role="dialog" aria-modal="true"><div className="agent-dialog studio-dialog"><div className="provider-head"><div><span className="eyebrow">WEBSITE CREATION</span><h2>3D Website Studio</h2><p>Generate a website and open it in an isolated local preview.</p></div><button className="icon-button" onClick={()=>setShowStudio(false)}>×</button></div><label className="studio-prompt-label">Describe the website<textarea rows="6" value={studioDescription} onChange={e=>setStudioDescription(e.target.value)} placeholder="Example: Build a futuristic product landing page with a rotating 3D electric vehicle, dark cinematic lighting, responsive navigation, product details and contact section."/></label><label className="studio-check"><input type="checkbox" checked={studioWith3D} onChange={e=>setStudioWith3D(e.target.checked)}/> Generate a custom 3D model with Meshy (may consume paid credits)</label><p className="provider-message">Requires a saved OpenAI API key. Meshy API key is also required when custom 3D model generation is enabled. No generation begins until you click Generate.</p><div className="studio-status">{studioStatus}</div>{studioResult&&<p className="provider-message">Saved website: {studioResult.htmlFile}</p>}<div className="provider-actions"><button className="secondary" onClick={()=>setShowStudio(false)}>Close</button><button className="send-button" disabled={studioBusy||studioDescription.trim().length<20} onClick={generateStudioSite}>{studioBusy?"Generating…":"Generate website"}</button></div></div></div>}
    {isDesktop&&showGit&&<div className="modal" role="dialog" aria-modal="true"><div className="agent-dialog"><div className="provider-head"><div><span className="eyebrow">VERSION CONTROL</span><h2>Git workspace</h2><p>Inspect repository status, review diffs and commit staged changes.</p></div><button className="icon-button" onClick={()=>setShowGit(false)}>×</button></div><div className="bot-project">Project: <strong>{project}</strong> · Branch: <strong>{gitInfo?.branch||"Unknown"}</strong></div><div className="provider-actions"><button className="secondary" disabled={gitBusy} onClick={refreshGit}>{gitBusy?"Refreshing…":"Refresh status"}</button></div>{gitError&&<p className="provider-message">{gitError}</p>}<div className="section-label">REPOSITORY STATUS</div><pre className="bot-log">{gitInfo?.status||"No Git status available."}</pre><div className="section-label">LATEST COMMITS</div><pre className="bot-log">{gitInfo?.log||"No commit history available."}</pre><div className="section-label">CHANGE SUMMARY</div><pre className="bot-log">{[gitInfo?.staged?"Staged changes:\n"+gitInfo.staged:"",gitInfo?.diff?"Unstaged changes:\n"+gitInfo.diff:""].filter(Boolean).join("\\n\\n")||"No change summary."}</pre><div className="section-label">DIFF REVIEW</div><pre className="bot-log" style={{maxHeight:260,overflow:"auto",whiteSpace:"pre-wrap"}}>{gitDiff||"No diff available."}</pre><label className="studio-prompt-label">Commit message<input value={gitMessage} maxLength={160} onChange={e=>setGitMessage(e.target.value)}/></label><div className="provider-actions"><button className="secondary" onClick={()=>setShowGit(false)}>Close</button><button className="send-button" disabled={gitBusy||!gitMessage.trim()} onClick={createGitCommit}>Commit staged files</button></div><p className="provider-message">Commits require a Windows approval dialog. Only files already staged by you are included; DEHIAGPT does not automatically stage all project files.</p></div></div>}
    {showProviders&&<div className="modal" role="dialog" aria-modal="true"><div className="provider-dialog"><div className="provider-head"><div><span className="eyebrow">MODEL CONNECTIONS</span><h2>Providers & API keys</h2></div><button className="icon-button" onClick={()=>setShowProviders(false)}>×</button></div><div className="provider-layout"><section className="provider-list"><div className="section-label">CONFIGURED PROVIDERS</div>{providers.map(p=><button className="provider-item" key={p.id} onClick={()=>{setTemplate(p.custom?"custom":p.id);setPName(p.name);setBase(p.baseUrl);setModelLines((p.models||[]).map(x=>x.id).join("\n"));}}>{p.name}<small>{keys[p.id]||p.configured?"Key saved":"Key not configured"}</small></button>)}</section><section className="provider-form"><label>Provider<select value={template} onChange={e=>chooseTemplate(e.target.value)}>{Object.keys(templates).map(t=><option key={t} value={t}>{t}</option>)}</select></label><label>Display name<input value={pName} onChange={e=>setPName(e.target.value)}/></label><label>API base URL<input value={base} onChange={e=>setBase(e.target.value)}/></label><label>API key<input type="password" value={apiKey} onChange={e=>setApiKey(e.target.value)} placeholder="Paste provider API key"/></label><label>Models (one per line)<textarea rows="5" value={modelLines} onChange={e=>setModelLines(e.target.value)}/></label><div className="provider-actions"><button className="secondary" onClick={()=>saveProvider(true)}>Test connection</button><button className="send-button" onClick={()=>saveProvider(false)}>Save provider</button></div><p className="provider-message">{providerStatus}</p>{isDesktop&&<><div className="mesh-key-panel"><div className="section-label">MESHY 3D GENERATION</div><label>Meshy API key<input type="password" value={meshyKey} onChange={e=>setMeshyKey(e.target.value)} placeholder={keys.meshy?"Key saved · enter a new key to replace":"Paste Meshy API key"}/></label><div className="provider-actions"><span className="provider-message">{keys.meshy?"Meshy key configured": "Meshy key not configured"}</span><button className="send-button" disabled={!meshyKey.trim()} onClick={saveMeshyKey}>Save Meshy key</button></div><p className="provider-message">3D generation can consume Meshy credits. The key is encrypted locally; generation only runs when you explicitly request a 3D model.</p></div><div className="mesh-key-panel"><div className="section-label">EXA NEURAL WEB SEARCH</div><label>Exa API key<input type="password" value={exaKey} onChange={e=>setExaKey(e.target.value)} placeholder={keys.exa?"Key saved · enter a new key to replace":"Paste Exa API key"}/></label><div className="provider-actions"><span className="provider-message">{keys.exa?"Exa key configured":"Exa key not configured"}</span><button className="send-button" disabled={!exaKey.trim()} onClick={saveExaKey}>Save Exa key</button></div><p className="provider-message">The Exa key is encrypted locally. Neural Search is only called when its tool is enabled and the AI requests it.</p></div><div className="mesh-key-panel"><div className="section-label">TAVILY WEB SEARCH</div><label>Tavily API key<input type="password" value={tavilyKey} onChange={e=>setTavilyKey(e.target.value)} placeholder={keys.tavily?"Key saved · enter a new key to replace":"Paste Tavily API key"}/></label><div className="provider-actions"><span className="provider-message">{keys.tavily?"Tavily key configured":"Tavily key not configured"}</span><button className="send-button" disabled={!tavilyKey.trim()} onClick={saveTavilyKey}>Save Tavily key</button></div><p className="provider-message">Tavily Search sends the key in the HTTPS request body. It is encrypted locally and only used when the search tool is enabled.</p></div></>}{!isDesktop&&<p className="provider-message">Exa, Tavily and Meshy plugin credentials are managed in the Windows desktop app. Browser mode stores only model-provider keys in the encrypted cloud vault.</p>}</section></div></div></div>}
    {isDesktop&&showAgents&&<div className="modal" role="dialog" aria-modal="true"><div className="agent-dialog"><div className="provider-head"><div><span className="eyebrow">DEVELOPER TOOLCHAIN</span><h2>Coding agent installer</h2><p>Install official command-line coding agents on this Windows account.</p></div><button className="icon-button" onClick={()=>setShowAgents(false)}>×</button></div><div className="agent-list">{[{id:"claude",name:"Claude Code",detail:"Anthropic coding agent · native Windows installer"},{id:"codex",name:"OpenAI Codex CLI",detail:"OpenAI coding agent · npm global install"},{id:"gemini",name:"Gemini CLI",detail:"Google coding agent · npm global install"},{id:"opencode",name:"OpenCode CLI",detail:"Open-source coding agent · official npm CLI package"}].map(a=><div className="agent-row" key={a.id}><div><strong>{a.name}</strong><small>{a.detail}</small><span className={agentStatuses[a.id]?.installed?"agent-installed":"agent-missing"}>{agentStatuses[a.id]?.installed?"Installed · "+agentStatuses[a.id].version:"Not detected"}</span></div><button className="send-button" disabled={!!agentBusy} onClick={()=>installAgent(a.id)}>{agentBusy===a.id?"Installing…":agentStatuses[a.id]?.installed?"Reinstall / Update":"Install"}</button></div>)}</div>{agentOutput&&<pre className="agent-output">{agentOutput}</pre>}<p className="provider-message">Each installation requires confirmation. Sign in with the provider after installation. Installers download software from official sources.</p><div className="provider-actions"><button className="secondary" onClick={openAgents}>Refresh status</button><button className="secondary" onClick={()=>setShowAgents(false)}>Close</button></div></div></div>}
  </div>;
}
createRoot(document.getElementById("root")).render(<App/>);

import React, { useEffect, useState } from "react";

const TOOL_LABELS = {
  web_search: { icon: "🌐", label: "Searching the web" },
  exa_search: { icon: "🧠", label: "Neural web search" },
  tavily_search: { icon: "🌐", label: "Searching with Tavily" },
  read_url: { icon: "📖", label: "Reading a source" },
  run_python: { icon: "🧮", label: "Running analysis" },
  generate_image: { icon: "🎨", label: "Generating image" },
  generate_3d_model: { icon: "🧊", label: "Generating 3D model" },
  remember_research: { icon: "🧠", label: "Storing research memory" },
  recall_research: { icon: "🔎", label: "Recalling research" },
  list_research_pages: { icon: "📚", label: "Listing saved research" },
  delete_research_page: { icon: "🗑️", label: "Deleting saved research" },
  restore_research_page: { icon: "♻️", label: "Restoring saved research" }
};

export function AgentStatus({ busy = false }) {
  const [steps, setSteps] = useState([]);
  const [active, setActive] = useState([]);

  useEffect(() => {
    const removeStart = window.cyberspace.onPluginStart?.(step => {
      setActive(previous => [...previous.filter(item => item.id !== step.id), step]);
    }) || (() => {});
    const removeEnd = window.cyberspace.onPluginEnd?.(step => {
      setActive(previous => previous.filter(item => step.id ? item.id !== step.id : item.name !== step.name));
      setSteps(previous => [...previous, step].slice(-8));
    }) || (() => {});
    const clear = () => { setActive([]); setSteps([]); };
    const removeDone = window.cyberspace.onDone?.(clear) || (() => {});
    const removeError = window.cyberspace.onError?.(clear) || (() => {});
    return () => { removeStart(); removeEnd(); removeDone(); removeError(); };
  }, []);

  if (!busy && active.length === 0 && steps.length === 0) return null;

  return <section className="agent-status" aria-live="polite" aria-label="Agent activity">
    {steps.map((step, index) => {
      const meta = TOOL_LABELS[step.name] || { icon: "⚡", label: step.name };
      return <div className="agent-status-step completed" key={step.id || index}>
        <span>{meta.icon}</span><span>{meta.label}</span><span className="agent-status-check">✓</span>
      </div>;
    })}
    {active.map((step, index) => {
      const meta = TOOL_LABELS[step.name] || { icon: "⚡", label: step.name };
      return <div className="agent-status-step active" key={step.id || step.name + index}>
        <span className="agent-status-pulse">{meta.icon}</span><span>{meta.label}…</span>
      </div>;
    })}
    {busy && active.length === 0 && <div className="agent-status-step thinking">
      <span className="agent-status-pulse">✳</span><span>{steps.length ? "Preparing the next step" : "Agent is thinking"}…</span>
    </div>}
  </section>;
}

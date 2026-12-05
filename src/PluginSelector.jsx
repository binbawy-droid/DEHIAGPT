import React from "react";

export function PluginSelector({ activePlugins = [], onTogglePlugin }) {
  const availablePlugins = [
    { id: "web_search", name: "Web Search", desc: "Search the public internet", enabled: true },
    { id: "exa_search", name: "Neural Search (Exa)", desc: "Semantic web search; requires an Exa API key", enabled: true },
    { id: "tavily_search", name: "Tavily Search", desc: "Fast web search with a free-tier API key", enabled: true },
    { id: "read_url", name: "Read Web Page", desc: "Extract up to 8,000 characters from a public web page", enabled: true },
    { id: "remember_research", name: "Save Research Memory", desc: "Store a read source in local semantic memory using Ollama or optional OpenAI embeddings", enabled: true },
    { id: "recall_research", name: "Recall Research", desc: "Retrieve relevant saved research by meaning, not exact keywords", enabled: true },
    { id: "run_python", name: "Python Analysis", desc: "Run Python for data analysis after Windows approval; 60-second limit", enabled: true },
    { id: "generate_image", name: "Image Generation", desc: "Generate images with OpenAI and save them to Pictures", enabled: true },
    { id: "generate_3d_model", name: "Text-to-3D", desc: "Generate GLB 3D assets with Meshy; may consume credits", enabled: true },
    { id: "run_terminal_command", name: "Terminal / Shell", desc: "Built-in terminal access; each command requires approval", enabled: false, builtIn: true },
  ];

  return (
    <div className="plugin-controls" aria-label="AI tools">
      <span>TOOLS</span>
      {availablePlugins.map((plugin) => {
        const isEnabled = plugin.builtIn || activePlugins.includes(plugin.id);
        return (
          <button
            key={plugin.id}
            type="button"
            className={`plugin-toggle ${isEnabled ? "is-enabled" : ""} ${plugin.builtIn ? "is-locked" : ""}`}
            onClick={() => !plugin.builtIn && onTogglePlugin(plugin.id)}
            title={plugin.desc}
            aria-pressed={plugin.builtIn ? undefined : isEnabled}
            aria-disabled={plugin.builtIn || undefined}
            disabled={plugin.builtIn}
          >
            {plugin.name} {plugin.builtIn ? "· approval required" : isEnabled ? "✓" : "+"}
          </button>
        );
      })}
    </div>
  );
}

import React from "react";

export function PluginStatusBadge({ pluginState }) {
  if (!pluginState) return null;

  return (
    <div className="plugin-status-badge" role="status" aria-live="polite">
      <span className="plugin-status-icon" aria-hidden="true">⚡</span>
      <div className="plugin-status-content">
        <span className="plugin-status-title">Using Plugin: {pluginState.name}</span>
        <pre>{JSON.stringify(pluginState.args ?? {}, null, 2)}</pre>
      </div>
    </div>
  );
}

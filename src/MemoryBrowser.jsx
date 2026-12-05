import React, { useCallback, useEffect, useState } from "react";

export function MemoryBrowser({ onClose }) {
  const [pages, setPages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await window.cyberspace.listMemory();
      setPages(Array.isArray(result) ? result : []);
    } catch (err) {
      setError(err.message || "Could not load research memory.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const remove = async (url) => {
    if (!window.confirm("Soft-delete all saved chunks from this source? You can restore it later through the AI research tools.")) return;
    setDeleting(url);
    setError("");
    try {
      await window.cyberspace.deleteMemory(url);
      await refresh();
    } catch (err) {
      setError(err.message || "Could not delete this source.");
    } finally {
      setDeleting("");
    }
  };

  return (
    <div className="memory-browser">
      <div className="workspace-head">
        <div><span className="eyebrow">LOCAL SEMANTIC INDEX</span><h2>Research Memory</h2>
          <small>{pages.length} active sources</small></div>
        <div className="memory-actions">
          <button className="secondary" onClick={refresh} disabled={loading}>Refresh</button>
          {onClose && <button className="icon-button" onClick={onClose} aria-label="Close research memory">×</button>}
        </div>
      </div>
      {error && <p className="memory-error">{error}</p>}
      {loading ? <p className="provider-message">Loading saved sources…</p> :
        pages.length === 0 ? <p className="provider-message">No active sources yet. Web pages and indexed PDFs will appear here.</p> :
        <div className="memory-list">
          {pages.map(page => (
            <article className="memory-page" key={page.embeddingProvider + ":" + page.url}>
              <a href={page.url} target="_blank" rel="noreferrer">{page.url}</a>
              <div className="memory-page-footer">
                <span>{page.chunks} chunks · {page.embeddingProvider}</span>
                <button className="memory-delete" disabled={!!deleting} onClick={() => remove(page.url)}>
                  {deleting === page.url ? "Deleting…" : "Delete"}
                </button>
              </div>
            </article>
          ))}
        </div>}
      <p className="memory-note">Deletion hides source chunks from recall without physically removing the stored index records.</p>
    </div>
  );
}

const fs = require("fs");
const path = require("path");

const DIMENSIONS = { ollama: 768, openai: 1536 };
const MAX_TEXT = 80000;
let HNSW = null;
const indexes = new Map();

function getHnsw() {
  if (!HNSW) {
    try { HNSW = require("hnswlib-node").HierarchicalNSW; }
    catch { throw new Error("Semantic memory requires hnswlib-node. Run npm install hnswlib-node in the Electron project and restart."); }
  }
  return HNSW;
}

function chunkText(value, size = 1000, overlap = 150) {
  const text = String(value || "").replace(/\s+/g, " ").trim().slice(0, MAX_TEXT);
  const chunks = [];
  for (let i = 0; i < text.length; i += size - overlap) {
    const chunk = text.slice(i, i + size).trim();
    if (chunk) chunks.push(chunk);
  }
  return chunks;
}

function pathsFor(userDataDir, provider) {
  const base = path.join(userDataDir, "research-index-" + provider);
  return { index: base + ".bin", meta: base + ".meta.json", deleted: base + ".deleted.json" };
}

function loadIndex(userDataDir, provider) {
  const key = provider + ":" + userDataDir;
  if (indexes.has(key)) return indexes.get(key);
  const HierarchicalNSW = getHnsw();
  const dim = DIMENSIONS[provider];
  const files = pathsFor(userDataDir, provider);
  const idx = new HierarchicalNSW("cosine", dim);
  let meta = [];
  if (fs.existsSync(files.index)) {
    if (!fs.existsSync(files.meta)) throw new Error("Research index metadata is missing; index files were left untouched.");
    meta = JSON.parse(fs.readFileSync(files.meta, "utf8"));
    if (!Array.isArray(meta)) throw new Error("Research index metadata is invalid.");
    idx.readIndex(files.index);
    if (idx.getCurrentCount() !== meta.length) throw new Error("Research index and metadata counts do not match.");
  } else {
    idx.initIndex(50000);
  }
  let deleted = new Set();
  if (fs.existsSync(files.deleted)) {
    const saved = JSON.parse(fs.readFileSync(files.deleted, "utf8"));
    if (!Array.isArray(saved) || saved.some(id => !Number.isInteger(id) || id < 0 || id >= meta.length)) throw new Error("Research deletion metadata is invalid.");
    deleted = new Set(saved);
  }
  const state = { idx, meta, files, provider, dim, deleted };
  indexes.set(key, state);
  return state;
}

async function embedOllama(texts) {
  const response = await fetch("http://127.0.0.1:11434/api/embed", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: "nomic-embed-text", input: texts }),
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new Error("Ollama embedding request failed (HTTP " + response.status + "). Ensure Ollama is running and nomic-embed-text is installed.");
  const data = await response.json();
  const vectors = data.embeddings;
  if (!Array.isArray(vectors) || vectors.length !== texts.length || vectors.some(v => !Array.isArray(v) || v.length !== DIMENSIONS.ollama)) {
    throw new Error("Ollama returned embeddings with an unexpected shape. Expected 768 dimensions; check the nomic-embed-text model.");
  }
  return vectors;
}

async function embedOpenAI(texts, apiKey) {
  if (!apiKey) throw new Error("Ollama is unavailable. Start Ollama with nomic-embed-text, or save an OpenAI API key to use paid text-embedding-3-small embeddings.");
  const response = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + apiKey },
    body: JSON.stringify({ model: "text-embedding-3-small", input: texts }),
    signal: AbortSignal.timeout(45000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error("OpenAI embeddings failed (HTTP " + response.status + "): " + (data.error?.message || "Unknown API error"));
  const vectors = (data.data || []).sort((a, b) => a.index - b.index).map(x => x.embedding);
  if (vectors.length !== texts.length || vectors.some(v => !Array.isArray(v) || v.length !== DIMENSIONS.openai)) throw new Error("OpenAI returned embeddings with an unexpected dimension.");
  return vectors;
}

async function embed(texts, context) {
  try { return { provider: "ollama", vectors: await embedOllama(texts) }; }
  catch (localError) {
    if (!context.openaiApiKey) throw new Error(localError.message + " No OpenAI fallback key is configured.");
    if (typeof context.confirmOpenAIEmbedding !== "function" || !(await context.confirmOpenAIEmbedding(texts.length))) {
      throw new Error(localError.message + " OpenAI fallback was not approved; no research text was sent externally.");
    }
    return { provider: "openai", vectors: await embedOpenAI(texts, context.openaiApiKey) };
  }
}

function saveState(state) {
  state.idx.writeIndex(state.files.index);
  const temp = state.files.meta + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(state.meta), "utf8");
  fs.renameSync(temp, state.files.meta);
  const deletedTemp = state.files.deleted + ".tmp";
  fs.writeFileSync(deletedTemp, JSON.stringify([...state.deleted]), "utf8");
  fs.renameSync(deletedTemp, state.files.deleted);
}

async function rememberPage(url, text, context = {}) {
  const safeUrl = String(url || "").trim();
  let parsedUrl;
  try { parsedUrl = new URL(safeUrl); } catch { throw new Error("Research memory requires a valid HTTPS or local file URL."); }
  const validHttps = parsedUrl.protocol === "https:" && Boolean(parsedUrl.hostname);
  const validLocalFile = parsedUrl.protocol === "file:" && Boolean(parsedUrl.pathname);
  if ((!validHttps && !validLocalFile) || safeUrl.length > 4096) {
    throw new Error("Research memory accepts HTTPS sources or local file URLs only.");
  }
  const chunks = chunkText(text);
  if (!chunks.length) throw new Error("No readable page text was supplied to remember.");
  const embedded = await embed(chunks, context);
  const state = loadIndex(context.userDataDir, embedded.provider);
  if (state.idx.getCurrentCount() + chunks.length > 50000) throw new Error("Research memory reached its 50,000-chunk limit.");
  for (let i = 0; i < chunks.length; i++) {
    const label = state.meta.length;
    state.idx.addPoint(embedded.vectors[i], label);
    state.meta.push({ url: safeUrl, chunk: chunks[i], savedAt: new Date().toISOString() });
  }
  saveState(state);
  return "Stored " + chunks.length + " research chunks from " + safeUrl + " using " + embedded.provider + " embeddings.";
}

async function recall(query, k = 5, context = {}) {
  const cleanQuery = String(query || "").trim();
  if (cleanQuery.length < 2 || cleanQuery.length > 2000) throw new Error("Research-memory query must be 2–2000 characters.");
  const count = Math.max(1, Math.min(10, Number(k) || 5));
  let embedded;
  try { embedded = { provider: "ollama", vectors: await embedOllama([cleanQuery]) }; }
  catch (localError) {
    const openaiIndexExists = fs.existsSync(pathsFor(context.userDataDir, "openai").index);
    if (!openaiIndexExists || !context.openaiApiKey) return "No local embedding service is available for this query. Start Ollama with nomic-embed-text, or use the OpenAI embedding index only after explicit approval.";
    if (typeof context.confirmOpenAIEmbedding !== "function" || !(await context.confirmOpenAIEmbedding(1))) {
      return "OpenAI embedding fallback was not approved; the query was not sent externally.";
    }
    embedded = { provider: "openai", vectors: await embedOpenAI([cleanQuery], context.openaiApiKey) };
  }
  const files = pathsFor(context.userDataDir, embedded.provider);
  if (!fs.existsSync(files.index)) {
    if (embedded.provider === "ollama" && context.openaiApiKey && fs.existsSync(pathsFor(context.userDataDir, "openai").index)) {
      if (typeof context.confirmOpenAIEmbedding !== "function" || !(await context.confirmOpenAIEmbedding(1))) {
        return "OpenAI embedding fallback was not approved; the query was not sent externally.";
      }
      embedded = { provider: "openai", vectors: await embedOpenAI([cleanQuery], context.openaiApiKey) };
    } else return "No research memory stored for this embedding model yet. Read a useful source and call remember_research first.";
  }
  const state = loadIndex(context.userDataDir, embedded.provider);
  if (!state.meta.length) return "No research memory yet.";
  const liveCount = state.meta.length - state.deleted.size;
  if (!liveCount) return "No research memory yet.";
  const searchCount = Math.min(state.meta.length, count + state.deleted.size);
  const results = state.idx.searchKnn(embedded.vectors[0], searchCount);
  const matches = results.neighbors.map((id, i) => ({ id, distance: results.distances[i] }))
    .filter(hit => !state.deleted.has(hit.id)).slice(0, count);
  return matches.map(hit => {
    const item = state.meta[hit.id];
    return "[" + hit.distance.toFixed(3) + "] " + item.url + "\n" + item.chunk;
  }).join("\n\n") || "No matching active research found.";
}

function listPages(context = {}) {
  const pages = new Map();
  for (const provider of Object.keys(DIMENSIONS)) {
    const files = pathsFor(context.userDataDir, provider);
    if (!fs.existsSync(files.index)) continue;
    const state = loadIndex(context.userDataDir, provider);
    state.meta.forEach((item, id) => {
      if (state.deleted.has(id)) return;
      const entry = pages.get(item.url) || { url: item.url, chunks: 0, embeddingProvider: provider };
      entry.chunks++;
      pages.set(item.url, entry);
    });
  }
  return [...pages.values()];
}

function deletePage(url, context = {}) {
  const target = String(url || "").trim();
  let parsed;
  try { parsed = new URL(target); } catch { throw new Error("Provide the exact saved source URL to delete."); }
  if (!((parsed.protocol === "https:" && parsed.hostname) || (parsed.protocol === "file:" && parsed.pathname))) {
    throw new Error("Only HTTPS and local file sources can be deleted.");
  }
  let deletedCount = 0;
  for (const provider of Object.keys(DIMENSIONS)) {
    const files = pathsFor(context.userDataDir, provider);
    if (!fs.existsSync(files.index)) continue;
    const state = loadIndex(context.userDataDir, provider);
    state.meta.forEach((item, id) => {
      if (item.url === target && !state.deleted.has(id)) { state.deleted.add(id); deletedCount++; }
    });
    if (deletedCount) saveState(state);
  }
  return deletedCount ? "Soft-deleted " + deletedCount + " research chunks from " + target + ". The index data remains recoverable." : "No active saved chunks found for that exact URL.";
}

function restorePage(url, context = {}) {
  const target = String(url || "").trim();
  let restored = 0;
  for (const provider of Object.keys(DIMENSIONS)) {
    const files = pathsFor(context.userDataDir, provider);
    if (!fs.existsSync(files.index)) continue;
    const state = loadIndex(context.userDataDir, provider);
    state.meta.forEach((item, id) => {
      if (item.url === target && state.deleted.delete(id)) restored++;
    });
    if (restored) saveState(state);
  }
  return restored ? "Restored " + restored + " research chunks." : "No deleted chunks found for that URL.";
}

module.exports = { rememberPage, recall, listPages, deletePage, restorePage, chunkText };

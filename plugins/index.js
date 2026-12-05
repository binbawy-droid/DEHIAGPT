const PLUGIN_TOOLS = [
  {
    type: "function",
    function: {
      name: "web_search",
      description: "Search the public web for current information. Return source titles, URLs, and snippets.",
      parameters: {
        type: "object",
        properties: { query: { type: "string", description: "Focused search query, up to 400 characters." } },
        required: ["query"],
        additionalProperties: false
      }
    }
  },
  {
    type: "function",
    function: {
      name: "exa_search",
      description: "Search the web using Exa neural search for current events, research, facts, GitHub projects, papers, PDFs, and social posts. Use when Exa Search is enabled.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Focused search query, up to 400 characters." },
          num_results: { type: "number", description: "Number of results, from 1 to 10. Default 5." },
          category: { type: "string", enum: ["news", "github", "paper", "pdf", "tweet"] }
        },
        required: ["query"],
        additionalProperties: false
      }
    }
  },
  {
    type: "function",
    function: {
      name: "tavily_search",
      description: "Search the web using Tavily for current information and research. Returns titles, URLs and content snippets.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Focused search query, up to 400 characters." },
          num_results: { type: "number", description: "Number of results, from 1 to 10. Default 5." },
          topic: { type: "string", enum: ["general", "news"] }
        },
        required: ["query"],
        additionalProperties: false
      }
    }
  },
  {
    type: "function",
    function: {
      name: "read_url",
      description: "Fetch and extract a public web page, automatically chunk and store up to 80,000 characters in local semantic research memory, and return the source URL plus readable text. Use after web search; local Ollama embeddings are preferred.",
      parameters: {
        type: "object",
        properties: { url: { type: "string", description: "Public HTTP or HTTPS page URL." } },
        required: ["url"],
        additionalProperties: false
      }
    }
  },
  {
    type: "function",
    function: {
      name: "remember_research",
      description: "Store text from a public source already read with read_url into persistent semantic research memory. Use the exact source URL and extracted page text. Ollama nomic-embed-text is preferred for local free embeddings; OpenAI is an optional paid fallback.",
      parameters: {
        type: "object",
        properties: {
          url: { type: "string", description: "HTTPS URL of the source page." },
          text: { type: "string", description: "Extracted readable source text, up to 80,000 characters." }
        },
        required: ["url", "text"],
        additionalProperties: false
      }
    }
  },
  {
    type: "function",
    function: {
      name: "recall_research",
      description: "Search previously saved research semantically and return the most relevant source chunks with their URLs.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Question or concept to retrieve from saved research." },
          k: { type: "number", description: "Number of relevant chunks, 1–10; default 5." }
        },
        required: ["query"],
        additionalProperties: false
      }
    }
  },
  {
    type: "function",
    function: {
      name: "list_research_pages",
      description: "List active source URLs stored in persistent semantic research memory, with chunk counts.",
      parameters: { type: "object", properties: {}, additionalProperties: false }
    }
  },
  {
    type: "function",
    function: {
      name: "delete_research_page",
      description: "Soft-delete all chunks for one exact HTTPS source URL from semantic research memory. The records remain recoverable.",
      parameters: {
        type: "object",
        properties: { url: { type: "string", description: "Exact HTTPS URL previously stored." } },
        required: ["url"],
        additionalProperties: false
      }
    }
  },
  {
    type: "function",
    function: {
      name: "restore_research_page",
      description: "Restore previously soft-deleted chunks for one exact HTTPS source URL.",
      parameters: {
        type: "object",
        properties: { url: { type: "string", description: "Exact HTTPS URL previously soft-deleted." } },
        required: ["url"],
        additionalProperties: false
      }
    }
  },
  {
    type: "function",
    function: {
      name: "run_python",
      description: "Execute Python code for data analysis and computation after user approval. Standard installed Python packages may be available. Save charts with plt.savefig('chart.png'); generated files are listed in the result.",
      parameters: {
        type: "object",
        properties: {
          code: { type: "string", description: "Complete Python code to run, maximum 100,000 characters." }
        },
        required: ["code"],
        additionalProperties: false
      }
    }
  },
  {
    type: "function",
    function: {
      name: "generate_image",
      description: "Generate an image from a detailed text prompt and save it in the user's Pictures folder.",
      parameters: {
        type: "object",
        properties: {
          prompt: { type: "string", description: "Detailed description of the image to generate, up to 4000 characters." },
          size: { type: "string", enum: ["1024x1024", "1536x1024", "1024x1536"] }
        },
        required: ["prompt"],
        additionalProperties: false
      }
    }
  },
  {
    type: "function",
    function: {
      name: "generate_3d_model",
      description: "Generate a 3D model from a text prompt using Meshy and save the completed GLB into the active project's 3d-assets folder. This may consume paid Meshy credits; only call when the user explicitly requests generation.",
      parameters: {
        type: "object",
        properties: {
          prompt: { type: "string", description: "Detailed description of the 3D asset, up to 1000 characters." },
          art_style: { type: "string", enum: ["realistic", "sculpture", "pbr"] }
        },
        required: ["prompt"],
        additionalProperties: false
      }
    }
  }
];

function decodeHtml(value) {
  return String(value || "")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
}

function cleanText(value) {
  return decodeHtml(String(value || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()).slice(0, 1200);
}

async function generateImage(args = {}, context = {}) {
  const prompt = String(args.prompt || "").trim();
  const size = args.size || "1024x1024";
  if (prompt.length < 5 || prompt.length > 4000) throw new Error("Image prompt must be between 5 and 4000 characters.");
  if (!["1024x1024", "1536x1024", "1024x1536"].includes(size)) throw new Error("Unsupported image size.");
  if (!context.apiKey) throw new Error("Add and save your OpenAI API key in Providers & API keys before using Image Generation.");
  if (!context.picturesDir) throw new Error("The Windows Pictures folder is unavailable.");

  const response = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + context.apiKey },
    body: JSON.stringify({ model: "gpt-image-2.5-flare", prompt, size, n: 1, output_format: "png" }),
    signal: AbortSignal.timeout(180000)
  });
  const responseText = await response.text();
  let data;
  try { data = JSON.parse(responseText); } catch { throw new Error("OpenAI returned an unreadable image response (HTTP " + response.status + ")."); }
  if (!response.ok) throw new Error("OpenAI image generation failed (HTTP " + response.status + "): " + (data.error?.message || "Unknown API error"));
  const b64 = data.data?.[0]?.b64_json;
  if (!b64 || typeof b64 !== "string") throw new Error("OpenAI did not return image data.");
  const buffer = Buffer.from(b64, "base64");
  if (!buffer.length || buffer.length > 30 * 1024 * 1024) throw new Error("Generated image data is empty or exceeds the 30 MB safety limit.");

  const fs = require("fs/promises");
  const path = require("path");
  await fs.mkdir(context.picturesDir, { recursive: true });
  const savePath = path.join(context.picturesDir, "cyberspace-ai-" + Date.now() + ".png");
  await fs.writeFile(savePath, buffer, { flag: "wx" });
  return "Image generated successfully and saved to: " + savePath;
}

async function generate3DModel(args = {}, context = {}) {
  const prompt = String(args.prompt || "").trim();
  const artStyle = args.art_style || "realistic";
  if (prompt.length < 5 || prompt.length > 1000) throw new Error("3D prompt must be between 5 and 1000 characters.");
  if (!["realistic", "sculpture", "pbr"].includes(artStyle)) throw new Error("Unsupported Meshy art style.");
  if (!context.meshyApiKey) throw new Error("Add your Meshy API key in Providers & API keys before generating a 3D model.");
  if (!context.projectRoot) throw new Error("The active project folder is unavailable.");

  const headers = { "Content-Type": "application/json", Authorization: "Bearer " + context.meshyApiKey };
  const startResponse = await fetch("https://api.meshy.ai/openapi/v2/text-to-3d", {
    method: "POST", headers,
    body: JSON.stringify({ mode: "preview", prompt, art_style: artStyle }),
    signal: AbortSignal.timeout(30000)
  });
  const startText = await startResponse.text();
  let task;
  try { task = JSON.parse(startText); } catch { throw new Error("Meshy returned an unreadable task response."); }
  if (!startResponse.ok) throw new Error("Meshy task creation failed (HTTP " + startResponse.status + "): " + (task.message || task.error || "Unknown API error"));
  const taskId = String(task.result || task.id || "").trim();
  if (!taskId || taskId.length > 160) throw new Error("Meshy did not return a valid task ID.");

  const startedAt = Date.now();
  let result;
  while (Date.now() - startedAt < 10 * 60 * 1000) {
    await new Promise(resolve => setTimeout(resolve, 5000));
    const statusResponse = await fetch("https://api.meshy.ai/openapi/v2/text-to-3d/" + encodeURIComponent(taskId), {
      headers: { Authorization: "Bearer " + context.meshyApiKey },
      signal: AbortSignal.timeout(30000)
    });
    const statusText = await statusResponse.text();
    try { result = JSON.parse(statusText); } catch { throw new Error("Meshy returned an unreadable task status."); }
    if (!statusResponse.ok) throw new Error("Meshy status check failed (HTTP " + statusResponse.status + ").");
    if (result.status === "SUCCEEDED") break;
    if (result.status === "FAILED" || result.status === "CANCELED") throw new Error("Meshy 3D generation " + result.status.toLowerCase() + ": " + (result.task_error?.message || result.message || "No additional details."));
  }
  if (result?.status !== "SUCCEEDED") throw new Error("Meshy generation timed out after 10 minutes. Task ID: " + taskId);
  const glbUrl = result.model_urls?.glb;
  if (typeof glbUrl !== "string") throw new Error("Meshy completed but did not provide a GLB download.");
  let parsedUrl;
  try { parsedUrl = new URL(glbUrl); } catch { throw new Error("Meshy returned an invalid model URL."); }
  if (parsedUrl.protocol !== "https:") throw new Error("Blocked non-HTTPS model download URL.");

  const download = await fetch(parsedUrl, { signal: AbortSignal.timeout(120000) });
  if (!download.ok) throw new Error("GLB download failed (HTTP " + download.status + ").");
  const declaredSize = Number(download.headers.get("content-length") || 0);
  if (declaredSize > 100 * 1024 * 1024) throw new Error("GLB exceeds the 100 MB size limit.");
  const buffer = Buffer.from(await download.arrayBuffer());
  if (!buffer.length || buffer.length > 100 * 1024 * 1024) throw new Error("Downloaded GLB is empty or exceeds 100 MB.");
  if (buffer.subarray(0, 4).toString("ascii") !== "glTF") throw new Error("Downloaded file is not a valid GLB asset.");

  const fs = require("fs/promises");
  const path = require("path");
  const outputDir = path.join(context.projectRoot, "3d-assets");
  await fs.mkdir(outputDir, { recursive: true });
  const slug = prompt.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "meshy-model";
  const savePath = path.join(outputDir, slug + "-" + Date.now() + ".glb");
  await fs.writeFile(savePath, buffer, { flag: "wx" });
  return "3D model generated successfully. GLB saved to: " + savePath + " (Task " + taskId + ")";
}

async function exaSearch(args = {}, context = {}) {
  const query = String(args.query || "").trim();
  const numResults = Number(args.num_results ?? 5);
  const category = args.category ? String(args.category) : "";
  if (query.length < 2 || query.length > 400) throw new Error("Exa search query must be between 2 and 400 characters.");
  if (!Number.isInteger(numResults) || numResults < 1 || numResults > 10) throw new Error("Exa result count must be an integer from 1 to 10.");
  if (category && !["news", "github", "paper", "pdf", "tweet"].includes(category)) throw new Error("Unsupported Exa search category.");
  if (!context.exaApiKey) throw new Error("Add and save your Exa API key in Providers & API keys before using Neural Web Search.");

  const response = await fetch("https://api.exa.ai/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": context.exaApiKey },
    body: JSON.stringify({
      query,
      numResults,
      contents: { text: { maxCharacters: 1000 } },
      ...(category ? { category } : {})
    }),
    signal: AbortSignal.timeout(30000)
  });
  const responseText = await response.text();
  let data;
  try { data = JSON.parse(responseText); }
  catch { throw new Error("Exa returned an unreadable response (HTTP " + response.status + ")."); }
  if (!response.ok) throw new Error("Exa search failed (HTTP " + response.status + "): " + (data.error?.message || data.message || "Unknown API error"));
  const results = (Array.isArray(data.results) ? data.results : []).slice(0, numResults).map(item => ({
    title: String(item.title || "Untitled").slice(0, 300),
    url: String(item.url || "").slice(0, 2000),
    snippet: String(item.text || "").slice(0, 300)
  })).filter(item => /^https:\/\//i.test(item.url));
  return results.length ? JSON.stringify({ provider: "Exa Neural Search", query, results }, null, 2) : "No Exa search results found.";
}

async function tavilySearch(args = {}, context = {}) {
  const query = String(args.query || "").trim();
  const maxResults = Number(args.num_results ?? 5);
  const topic = args.topic || "general";
  if (query.length < 2 || query.length > 400) throw new Error("Tavily query must be between 2 and 400 characters.");
  if (!Number.isInteger(maxResults) || maxResults < 1 || maxResults > 10) throw new Error("Tavily result count must be an integer from 1 to 10.");
  if (!["general", "news"].includes(topic)) throw new Error("Unsupported Tavily topic.");
  if (!context.tavilyApiKey) throw new Error("Add and save your Tavily API key in Providers & API keys before using Tavily Search.");
  const response = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ api_key: context.tavilyApiKey, query, max_results: maxResults, topic, search_depth: "basic", include_answer: false, include_raw_content: false }),
    signal: AbortSignal.timeout(25000)
  });
  const raw = await response.text();
  let data;
  try { data = JSON.parse(raw); } catch { throw new Error("Tavily returned an unreadable response (HTTP " + response.status + ")."); }
  if (!response.ok) throw new Error("Tavily search failed (HTTP " + response.status + "): " + (data.detail || data.message || "Unknown API error"));
  const results = (Array.isArray(data.results) ? data.results : []).slice(0, maxResults).map(x => ({
    title: String(x.title || "Untitled").slice(0, 300),
    url: String(x.url || "").slice(0, 2000),
    snippet: String(x.content || "").slice(0, 500),
    score: typeof x.score === "number" ? x.score : undefined
  })).filter(x => /^https:\/\//i.test(x.url));
  return results.length ? JSON.stringify({ provider: "Tavily Search", query, results }, null, 2) : "No Tavily search results found.";
}

function isPublicWebUrl(value) {
  let u;
  try { u = new URL(value); } catch { return false; }
  if (!["http:", "https:"].includes(u.protocol) || u.username || u.password) return false;
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host === "::1" || host === "0.0.0.0" || host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd")) return false;
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a,b,c,d] = ipv4.slice(1).map(Number);
    if ([a,b,c,d].some(n => n > 255) || a === 0 || a === 10 || a === 127 || a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31 || a === 192 && b === 168 || a >= 224) return false;
  }
  return true;
}

async function readUrl(args = {}, context = {}) {
  let current = String(args.url || "").trim();
  if (current.length > 2048 || !isPublicWebUrl(current)) throw new Error("Enter a valid public HTTP(S) URL. Local and private network addresses are blocked.");
  for (let redirects = 0; redirects <= 4; redirects++) {
    const response = await fetch(current, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; CYBERSPACE-DEV-TERMINAL/1.0)", Accept: "text/html,text/plain,application/xhtml+xml" },
      redirect: "manual",
      signal: AbortSignal.timeout(18000)
    });
    if ([301,302,303,307,308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location || redirects === 4) throw new Error("Page redirect limit reached.");
      current = new URL(location, current).toString();
      if (!isPublicWebUrl(current)) throw new Error("Page redirected to a blocked local or private address.");
      continue;
    }
    if (!response.ok) throw new Error("Page fetch failed (HTTP " + response.status + ").");
    const type = (response.headers.get("content-type") || "").toLowerCase();
    if (!(type.includes("text/html") || type.includes("text/plain") || type.includes("application/xhtml+xml"))) throw new Error("This URL does not return a readable HTML or text page.");
    const reader = response.body?.getReader();
    if (!reader) throw new Error("Page returned an empty response.");
    const chunks = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 2 * 1024 * 1024) { await reader.cancel(); throw new Error("Page exceeds the 2 MB reading limit."); }
      chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    const html = new TextDecoder("utf-8").decode(bytes);
    const text = html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, " ")
      .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript\s*>/gi, " ")
      .replace(/<!--([\s\S]*?)-->/g, " ")
      .replace(/<\/(p|div|h[1-6]|li|tr|section|article|br)\s*>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
      .replace(/\s+/g, " ").trim();
    const pageText = text.slice(0, 80000);
    if (!pageText) return "No readable text was extracted from this page.";
    let memoryStatus = "Research memory unavailable.";
    try {
      const { rememberPage } = require("../research-memory");
      memoryStatus = await rememberPage(current, pageText, context);
    } catch (error) {
      memoryStatus = "Page read succeeded, but automatic memory storage failed: " + error.message;
    }
    return JSON.stringify({ url: current, extractedCharacters: pageText.length, text: pageText.slice(0, 18000), memory: memoryStatus }, null, 2);
  }
  throw new Error("Unable to read page after redirects.");
}

async function executePlugin(name, args = {}, context = {}) {
  if (name === "remember_research") {
    const { rememberPage } = require("../research-memory");
    return rememberPage(args.url, args.text, context);
  }
  if (name === "recall_research") {
    const { recall } = require("../research-memory");
    return recall(args.query, args.k, context);
  }
  if (name === "list_research_pages") {
    const { listPages } = require("../research-memory");
    return JSON.stringify(listPages(context), null, 2);
  }
  if (name === "delete_research_page") {
    const { deletePage } = require("../research-memory");
    return deletePage(args.url, context);
  }
  if (name === "restore_research_page") {
    const { restorePage } = require("../research-memory");
    return restorePage(args.url, context);
  }
  if (name === "exa_search") return exaSearch(args, context);
  if (name === "tavily_search") return tavilySearch(args, context);
  if (name === "read_url") return readUrl(args, context);
  if (name === "generate_image") return generateImage(args, context);
  if (name === "generate_3d_model") return generate3DModel(args, context);
  if (name !== "web_search") throw new Error("Unknown plugin: " + name);
  const query = String(args.query || "").trim();
  if (query.length < 2 || query.length > 400) throw new Error("Search query must be between 2 and 400 characters.");

  const response = await fetch("https://html.duckduckgo.com/html/?q=" + encodeURIComponent(query), {
    headers: { "User-Agent": "Mozilla/5.0 CYBERSPACE-DEV-TERMINAL/1.0", "Accept": "text/html" },
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error("Web search returned HTTP " + response.status);
  const html = (await response.text()).slice(0, 2 * 1024 * 1024);
  const titles = [...html.matchAll(/<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)];
  const snippets = [...html.matchAll(/<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi)];
  const results = titles.slice(0, 5).map((match, index) => {
    let url = decodeHtml(match[1]);
    const redirect = url.match(/[?&]uddg=([^&]+)/);
    if (redirect) { try { url = decodeURIComponent(redirect[1]); } catch {} }
    return { title: cleanText(match[2]), url, snippet: cleanText(snippets[index]?.[1] || "") };
  }).filter(item => item.title && /^https?:\/\//i.test(item.url));

  if (!results.length) return "No search results were extracted. The search provider may have changed its page format.";
  return JSON.stringify({ query, results }, null, 2);
}

module.exports = { PLUGIN_TOOLS, executePlugin };

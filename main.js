const { app, BrowserWindow, ipcMain, dialog, safeStorage, protocol } = require("electron");
protocol.registerSchemesAsPrivileged([{ scheme: "cyberspace-asset", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);
const path = require("path");
const fsSync = require("fs");
const { PROVIDERS } = require("./providers");
const fs = require("fs/promises");
const { execFile, spawn } = require("child_process");
const { PLUGIN_TOOLS, executePlugin } = require("./plugins");

const PROJECTS_ROOT = path.resolve(__dirname, "..", "projects");
const CHATS_FILE = path.join(app.getPath("userData"), "chats.json");
const MAX_CHAT_STORE_BYTES = 10 * 1024 * 1024;
const MAX_AGENT_STEPS = 6;
const TOOLS = [
  { type: "function", function: { name: "list_files", description: "List files in the active project.", parameters: { type: "object", properties: { path: { type: "string" } } } } },
  { type: "function", function: { name: "read_file", description: "Read a UTF-8 file inside the active project.", parameters: { type: "object", properties: { path: { type: "string" } }, required: ["path"] } } },
  { type: "function", function: { name: "write_file", description: "Create or update a UTF-8 file inside the active project. Existing files are backed up.", parameters: { type: "object", properties: { path: { type: "string" }, content: { type: "string" } }, required: ["path", "content"] } } },
  { type: "function", function: { name: "run_command", description: "Run a PowerShell command in the active project after explicit user approval.", parameters: { type: "object", properties: { command: { type: "string" } }, required: ["command"] } } },
  ...PLUGIN_TOOLS
];

let mainWindow;
function send(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload);
}
function safePath(root, relativePath = ".") {
  const target = path.resolve(root, relativePath);
  if (target !== root && !target.startsWith(root + path.sep)) throw new Error("Blocked: path escapes the active project.");
  return target;
}

async function safeWorkspacePath(project, relativePath = ".", allowMissing = false) {
  const root = safePath(PROJECTS_ROOT, project);
  const rootReal = await fs.realpath(root);
  const target = safePath(root, relativePath);
  try {
    const resolved = await fs.realpath(target);
    if (resolved !== rootReal && !resolved.startsWith(rootReal + path.sep)) throw new Error("Blocked: symbolic link escapes the active project.");
    return target;
  } catch (error) {
    if (!allowMissing || error.code !== "ENOENT") throw error;
    let ancestor = path.dirname(target);
    let parentReal;
    while (true) {
      try { parentReal = await fs.realpath(ancestor); break; }
      catch (parentError) {
        if (parentError.code !== "ENOENT" || ancestor === root) throw parentError;
        ancestor = path.dirname(ancestor);
      }
    }
    if (parentReal !== rootReal && !parentReal.startsWith(rootReal + path.sep)) throw new Error("Blocked: parent path escapes the active project.");
    return target;
  }
}
async function ensureRoots() {
  await fs.mkdir(PROJECTS_ROOT, { recursive: true });
  await fs.mkdir(path.join(PROJECTS_ROOT, "NewProject"), { recursive: true });
}
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400, height: 900, minWidth: 980, minHeight: 650,
    backgroundColor: "#0f1117",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  mainWindow.loadFile(path.join(__dirname, "dist", "index.html"));
}
const ANALYSIS_ASSET_DIR = path.join(app.getPath("userData"), "analysis-assets");
app.whenReady().then(async () => {
  await ensureRoots();
  await fs.mkdir(ANALYSIS_ASSET_DIR, { recursive: true });
  protocol.handle("cyberspace-asset", async request => {
    try {
      const url = new URL(request.url);
      const filename = decodeURIComponent(url.pathname.replace(/^\//, ""));
      if (url.hostname !== "analysis" || !/^[a-f0-9]{32}\.(png|jpe?g|webp)$/i.test(filename)) return new Response("Not found", { status: 404 });
      const target = path.join(ANALYSIS_ASSET_DIR, filename);
      const bytes = await fs.readFile(target);
      const ext = path.extname(filename).toLowerCase();
      const type = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
      return new Response(bytes, { status: 200, headers: { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
    } catch { return new Response("Not found", { status: 404 }); }
  });
  await loadProviderStore();
  createWindow();
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

function loadChats() {
  try {
    if (!fsSync.existsSync(CHATS_FILE)) return [];
    const raw = fsSync.readFileSync(CHATS_FILE, "utf8");
    if (Buffer.byteLength(raw, "utf8") > MAX_CHAT_STORE_BYTES) throw new Error("Chat history file exceeds the size limit.");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 100) : [];
  } catch (error) {
    console.error("Chat history load failed:", error.message);
    return [];
  }
}
function saveChats(chats) {
  if (!Array.isArray(chats)) throw new Error("Chat history must be an array.");
  const data = JSON.stringify(chats.slice(0, 100), null, 2);
  if (Buffer.byteLength(data, "utf8") > MAX_CHAT_STORE_BYTES) throw new Error("Chat history exceeds the 10 MB storage limit.");
  fsSync.mkdirSync(path.dirname(CHATS_FILE), { recursive: true });
  const temporary = CHATS_FILE + ".tmp";
  fsSync.writeFileSync(temporary, data, "utf8");
  fsSync.renameSync(temporary, CHATS_FILE);
}
ipcMain.handle("memory:list", () => {
  const { listPages } = require("./research-memory");
  return listPages({ userDataDir: app.getPath("userData") });
});
ipcMain.handle("memory:delete", (_event, url) => {
  const { deletePage } = require("./research-memory");
  return deletePage(url, { userDataDir: app.getPath("userData") });
});
async function ingestPdfFile(selectedPath) {
  try {
    const filePath = path.resolve(String(selectedPath || ""));
    if (!selectedPath || path.extname(filePath).toLowerCase() !== ".pdf") throw new Error("Select a valid PDF file.");
    const stat = await fs.stat(filePath);
    if (!stat.isFile() || stat.size > 25 * 1024 * 1024) throw new Error("PDF must be a file no larger than 25 MB.");

    const { extractPdfText } = require("./pdf-extractor");
    const { pathToFileURL } = require("node:url");
    const { rememberPage } = require("./research-memory");
    const text = await extractPdfText(filePath);
    if (!text.trim()) throw new Error("No selectable text was found. This may be a scanned PDF requiring OCR.");

    const result = await rememberPage(pathToFileURL(filePath).href, text, {
      userDataDir: app.getPath("userData"),
      openaiApiKey: providerKeys.openai || "",
      confirmOpenAIEmbedding: async chunkCount => {
        const approval = await dialog.showMessageBox(mainWindow, {
          type: "warning", buttons: ["Send to OpenAI", "Cancel"], defaultId: 1, cancelId: 1,
          title: "Approve external PDF embeddings",
          message: "Ollama embeddings are unavailable. Allow sending PDF text to OpenAI?",
          detail: "OpenAI text-embedding-3-small will receive " + chunkCount + " text chunk(s). API usage may incur charges. No PDF text is sent unless you approve."
        });
        return approval.response === 0;
      }
    });
    return { ok: true, message: result, filePath, characters: text.length };
  } catch (err) {
    return { ok: false, message: "Failed to ingest PDF: " + err.message };
  }
}
ipcMain.handle("dialog:openPdf", async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: "Choose PDF documents to add to research memory",
    properties: ["openFile", "multiSelections"],
    filters: [{ name: "PDF documents", extensions: ["pdf"] }]
  });
  if (canceled) return [];
  return filePaths;
});
ipcMain.handle("docs:selectPdf", async () => {
  const filePaths = await dialog.showOpenDialog(mainWindow, {
    title: "Choose a PDF to add to research memory",
    properties: ["openFile"],
    filters: [{ name: "PDF documents", extensions: ["pdf"] }]
  });
  if (filePaths.canceled || !filePaths.filePaths.length) return { ok: false, cancelled: true, message: "PDF selection cancelled." };
  return ingestPdfFile(filePaths.filePaths[0]);
});
ipcMain.handle("docs:ingestPdf", async (_event, input = {}) => ingestPdfFile(input.filePath));
ipcMain.handle("chats:load", () => loadChats());
ipcMain.handle("chats:save", (_event, chats) => {
  saveChats(chats);
  return true;
});

// Import user-selected text/code files. Selection is explicit and files are read-only.
ipcMain.handle("dialog:openFiles", async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: "Attach files to chat",
    properties: ["openFile", "multiSelections"],
    filters: [
      { name: "Code & Text", extensions: ["js", "ts", "jsx", "tsx", "py", "json", "md", "txt", "csv", "html", "css", "xml", "yaml", "yml", "sql", "sh", "ps1", "java", "c", "cpp", "h", "cs", "go", "rs", "php", "rb"] },
      { name: "All Files", extensions: ["*"] }
    ]
  });
  if (canceled) return [];
  const MAX_FILE_BYTES = 1024 * 1024;
  const MAX_TOTAL_BYTES = 5 * 1024 * 1024;
  let totalBytes = 0;
  return filePaths.map(filePath => {
    try {
      const ext = path.extname(filePath).slice(1).toLowerCase();
      const allowed = new Set(["js","ts","jsx","tsx","py","json","md","txt","csv","html","css","xml","yaml","yml","sql","sh","ps1","java","c","cpp","h","cs","go","rs","php","rb"]);
      if (!allowed.has(ext)) return { path: filePath, name: path.basename(filePath), error: "Unsupported file type" };
      const stat = fsSync.statSync(filePath);
      if (!stat.isFile() || stat.size > MAX_FILE_BYTES || totalBytes + stat.size > MAX_TOTAL_BYTES)
        return { path: filePath, name: path.basename(filePath), error: "File exceeds the 1 MB per-file or 5 MB total limit" };
      const content = fsSync.readFileSync(filePath, "utf8");
      if (content.includes("\\u0000")) return { path: filePath, name: path.basename(filePath), error: "Binary files are not supported" };
      totalBytes += stat.size;
      return { path: filePath, name: path.basename(filePath), content };
    } catch {
      return { path: filePath, name: path.basename(filePath), error: "Could not read file" };
    }
  });
});

function runVersionCommand(command, args = []) {
  return new Promise(resolve => execFile(command, args, { windowsHide: true, timeout: 2500, maxBuffer: 128 * 1024 }, (error, stdout, stderr) => {
    const output = (stdout || stderr || "").trim();
    resolve(error ? null : output.split(/\\r?\\n/)[0].slice(0, 180));
  }));
}
async function detectLocalEnvironment() {
  const result = { platform: process.platform, python: null, pythonPath: null, ollama: null, node: process.versions.node, agents: {} };
  if (process.platform !== "win32") return result;
  const pythonChecks = await Promise.all([
    runVersionCommand("py", ["-3", "--version"]),
    runVersionCommand("python", ["--version"]),
    runVersionCommand("python3", ["--version"])
  ]);
  const pythonIndex = pythonChecks.findIndex(Boolean);
  if (pythonIndex >= 0) {
    result.python = pythonChecks[pythonIndex];
    result.pythonPath = ["py", "python", "python3"][pythonIndex];
  }
  const agentEntries = Object.entries({ claude: "claude", codex: "codex", gemini: "gemini" });
  const checks = await Promise.all([
    runVersionCommand("ollama", ["--version"]),
    ...agentEntries.map(([, command]) => runVersionCommand(command, ["--version"]))
  ]);
  result.ollama = checks[0];
  agentEntries.forEach(([id], index) => { result.agents[id] = checks[index + 1]; });
  return result;
}
ipcMain.handle("environment:detect", () => detectLocalEnvironment());
ipcMain.handle("app:status", () => ({
  apiUrl: PROVIDERS.google.baseUrl,
  defaultProvider: "google",
  keyConfigured: Boolean(Object.keys(providerKeys).some(id => id !== "meshy")),
  projectsRoot: PROJECTS_ROOT
}));
ipcMain.handle("projects:list", async () => {
  const entries = await fs.readdir(PROJECTS_ROOT, { withFileTypes: true });
  return entries.filter(x => x.isDirectory()).map(x => x.name);
});
ipcMain.handle("projects:create", async (_event, name) => {
  const clean = String(name || "").trim();
  if (!/^[\w .()-]{1,60}$/.test(clean) || clean === "." || clean === "..") throw new Error("Use a simple project folder name (letters, numbers, spaces, . _ -).");
  await fs.mkdir(safePath(PROJECTS_ROOT, clean), { recursive: true });
  return clean;
});
ipcMain.handle("files:list", async (_event, project, relative = ".") => {
  const root = safePath(PROJECTS_ROOT, project);
  const dir = await safeWorkspacePath(project, relative);
  const entries = await fs.readdir(dir, { withFileTypes: true });
  return entries.filter(x => !["node_modules", ".git", "__pycache__"].includes(x.name))
    .map(x => ({ name: x.name, path: path.relative(root, path.join(dir, x.name)).replace(/\\/g, "/"), type: x.isDirectory() ? "directory" : "file" }))
    .sort((a,b) => a.type === b.type ? a.name.localeCompare(b.name) : (a.type === "directory" ? -1 : 1));
});
ipcMain.handle("files:read", async (_event, project, relative) => {
  const target = await safeWorkspacePath(project, relative);
  return fs.readFile(target, "utf8");
});
ipcMain.handle("files:write", async (_event, project, relative, content) => {
  const root = safePath(PROJECTS_ROOT, project);
  const target = await safeWorkspacePath(project, relative, true);
  await fs.mkdir(path.dirname(target), { recursive: true });
  try {
    const previous = await fs.readFile(target);
    await fs.writeFile(target + ".bak", previous);
  } catch (error) { if (error.code !== "ENOENT") throw error; }
  await fs.writeFile(target, String(content), "utf8");
  return "Saved " + relative;
});

ipcMain.handle("files:create", async (_event, project, folder, name, kind) => {
  const root = safePath(PROJECTS_ROOT, project);
  const cleanName = String(name || "").trim();
  if (!/^[\w .()-]{1,100}$/.test(cleanName) || cleanName === "." || cleanName === "..") throw new Error("Use a simple file or folder name.");
  const parent = await safeWorkspacePath(project, folder || ".");
  const target = await safeWorkspacePath(project, path.join(folder || ".", cleanName), true);
  if (kind === "directory") {
    await fs.mkdir(target);
    return { path: path.relative(root, target).replace(/\\/g, "/"), type: "directory" };
  }
  if (kind !== "file") throw new Error("Unsupported workspace item type.");
  const handle = await fs.open(target, "wx");
  await handle.close();
  return { path: path.relative(root, target).replace(/\\/g, "/"), type: "file" };
});
ipcMain.handle("files:delete", async (_event, project, relative) => {
  const root = safePath(PROJECTS_ROOT, project);
  if (!relative || relative === "." || relative === "..") throw new Error("Select a file inside the project.");
  const target = await safeWorkspacePath(project, relative);
  const stat = await fs.lstat(target);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error("Only regular files can be deleted from this panel. Folders and links are protected.");
  const answer = await dialog.showMessageBox(mainWindow, {
    type: "warning", buttons: ["Delete file", "Cancel"], defaultId: 1, cancelId: 1,
    title: "Confirm file deletion", message: "Permanently delete this project file?",
    detail: "File: " + relative + "\\nThis action cannot be undone."
  });
  if (answer.response !== 0) return { cancelled: true };
  await fs.unlink(target);
  return { deleted: true, path: relative };
});


function runGit(root, args, timeout = 15000) {
  return new Promise((resolve, reject) => {
    execFile("git", args, { cwd: root, windowsHide: true, timeout, maxBuffer: 1024 * 1024, encoding: "utf8" }, (error, stdout, stderr) => {
      const output = String(stdout || "");
      const detail = String(stderr || "");
      if (error) {
        const message = (detail || output || error.message).trim().slice(0, 1600);
        reject(new Error(message));
        return;
      }
      resolve(output.trim());
    });
  });
}
function projectRoot(project) {
  const name = String(project || "");
  if (!/^[\w .()-]{1,60}$/.test(name) || name === "." || name === "..") throw new Error("Invalid project name.");
  return safePath(PROJECTS_ROOT, name);
}
ipcMain.handle("git:inspect", async (_event, project) => {
  const root = projectRoot(project);
  const status = await runGit(root, ["status", "--short", "--branch"]);
  const branch = await runGit(root, ["branch", "--show-current"]);
  const diff = await runGit(root, ["diff", "--stat"]);
  const staged = await runGit(root, ["diff", "--cached", "--stat"]);
  const log = await runGit(root, ["log", "-5", "--oneline"]);
  return { status, branch, diff, staged, log };
});
ipcMain.handle("git:diff", async (_event, project) => {
  const root = projectRoot(project);
  const unstaged = await runGit(root, ["diff", "--no-ext-diff", "--", "."], 20000);
  const staged = await runGit(root, ["diff", "--cached", "--no-ext-diff", "--", "."], 20000);
  return [staged ? "STAGED CHANGES\n" + staged : "", unstaged ? "UNSTAGED CHANGES\n" + unstaged : ""].filter(Boolean).join("\n\n").slice(0, 60000) || "No tracked changes.";
});
ipcMain.handle("git:commit", async (_event, project, message) => {
  const root = projectRoot(project);
  const cleanMessage = String(message || "").trim();
  if (!cleanMessage || cleanMessage.length > 160) throw new Error("Commit message must be 1–160 characters.");
  const staged = await runGit(root, ["diff", "--cached", "--name-only"]);
  if (!staged) throw new Error("Nothing is staged. Stage files in your Git client or terminal first; DEHIAGPT will not stage every project file automatically.");
  const answer = await dialog.showMessageBox(mainWindow, {
    type: "warning", buttons: ["Create commit", "Cancel"], defaultId: 1, cancelId: 1,
    title: "Approve Git commit",
    message: "Create a Git commit from the currently staged files?",
    detail: "Project: " + project + "\nMessage: " + cleanMessage + "\n\nOnly already-staged changes will be committed. Unstaged files will not be included."
  });
  if (answer.response !== 0) return { cancelled: true, output: "Commit cancelled." };
  const output = await runGit(root, ["commit", "-m", cleanMessage], 30000);
  return { success: true, output };
});

async function runPythonWithApproval(code) {
  if (typeof code !== "string" || !code.trim() || code.length > 100000) throw new Error("Python code must contain 1–100,000 characters.");
  const answer = await dialog.showMessageBox(mainWindow, {
    type: "warning", buttons: ["Run Python", "Cancel"], defaultId: 1, cancelId: 1,
    title: "Approve Python execution",
    message: "The AI requests permission to execute Python code on this PC.",
    detail: "Python runs with your Windows account permissions. It can access files and network resources available to your account. Review the code before allowing it. Runtime limit: 60 seconds.\n\n" + code.slice(0, 12000) + (code.length > 12000 ? "\n… code truncated in this approval preview …" : "")
  });
  if (answer.response !== 0) return "User denied Python execution.";
  const workDir = path.join(app.getPath("temp"), "cyberspace-analysis-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8));
  await fs.mkdir(workDir, { recursive: true });
  const scriptPath = path.join(workDir, "analysis.py");
  await fs.writeFile(scriptPath, code, "utf8");
  const pythonExe = path.join(process.env.LOCALAPPDATA || path.join(require("os").homedir(), "AppData", "Local"), "Programs", "Python", "Python311", "python.exe");
  let executable = fsSync.existsSync(pythonExe) ? pythonExe : "python";
  let pythonArgs = [scriptPath];
  if (!fsSync.existsSync(pythonExe)) {
    const pythonOnPath = await runVersionCommand("python", ["--version"]);
    if (!pythonOnPath && await runVersionCommand("py", ["-3", "--version"])) { executable = "py"; pythonArgs = ["-3", scriptPath]; }
  }
  return new Promise(resolve => {
    const child = spawn(executable, pythonArgs, { cwd: workDir, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "", stderr = "", settled = false, outputBytes = 0;
    const finish = result => { if (settled) return; settled = true; clearTimeout(timer); resolve(result); };
    const collect = (target, chunk) => {
      outputBytes += chunk.length;
      if (outputBytes > 10 * 1024 * 1024) { child.kill(); finish("Execution stopped: output exceeded the 10 MB limit."); return target; }
      return (target + chunk.toString("utf8")).slice(-10 * 1024 * 1024);
    };
    child.stdout.on("data", chunk => { stdout = collect(stdout, chunk); });
    child.stderr.on("data", chunk => { stderr = collect(stderr, chunk); });
    child.on("error", error => finish("Execution error: " + error.message));
    child.on("close", async code => {
      try {
        const generated = (await fs.readdir(workDir, { withFileTypes: true }))
          .filter(item => item.isFile() && item.name !== "analysis.py")
          .slice(0, 50)
          .map(item => path.join(workDir, item.name));
        const imageFiles = generated.filter(file => /\.(png|jpe?g|webp)$/i.test(file)).slice(0, 5);
        const chartLinks = [];
        for (const file of imageFiles) {
          const stat = await fs.stat(file);
          if (stat.size < 1 || stat.size > 5 * 1024 * 1024) continue;
          const ext = path.extname(file).toLowerCase();
          const safeExt = ext === ".png" ? ".png" : ext === ".webp" ? ".webp" : ".jpg";
          const assetName = require("crypto").randomBytes(16).toString("hex") + safeExt;
          await fs.copyFile(file, path.join(ANALYSIS_ASSET_DIR, assetName), fsSync.constants.COPYFILE_EXCL);
          chartLinks.push("![ " + path.basename(file).replace(/[\[\]]/g, "") + " ](cyberspace-asset://analysis/" + assetName + ")");
        }
        const otherFiles = generated.filter(file => !imageFiles.includes(file));
        const output = stdout || stderr || (code === 0 ? "Done." : "Python exited with code " + code + ".");
        finish(output + (stderr && stdout ? "\n\nSTDERR:\n" + stderr : "") +
          (otherFiles.length ? "\n\nGenerated files:\n" + otherFiles.join("\n") : "") +
          (chartLinks.length ? "\n\n### Charts\n\n" + chartLinks.join("\n\n") : ""));
      } catch (error) { finish((stdout || "") + "\nFile listing error: " + error.message); }
    });
    const timer = setTimeout(() => { child.kill(); finish("Execution timed out after 60 seconds.\n" + (stdout || "") + (stderr ? "\n" + stderr : "")); }, 60000);
  });
}

async function executeTool(name, args, project) {
  const root = safePath(PROJECTS_ROOT, project);
  if (name === "run_python") return runPythonWithApproval(args.code);
  if (name === "list_files") {
    const dir = safePath(root, args.path || ".");
    const items = await fs.readdir(dir, { withFileTypes: true });
    return items.map(x => (x.isDirectory() ? "DIR  " : "FILE ") + x.name).join("\n");
  }
  if (name === "read_file") return (await fs.readFile(safePath(root, args.path), "utf8")).slice(0, 30000);
  if (name === "write_file") {
    const target = safePath(root, args.path);
    await fs.mkdir(path.dirname(target), { recursive: true });
    try { await fs.copyFile(target, target + ".bak"); } catch (e) { if (e.code !== "ENOENT") throw e; }
    await fs.writeFile(target, args.content, "utf8");
    send("workspace:refresh");
    return "Saved " + args.path;
  }
  if (name === "run_command") {
    const answer = await dialog.showMessageBox(mainWindow, {
      type: "warning", buttons: ["Allow once", "Deny"], defaultId: 1, cancelId: 1,
      title: "Approve AI terminal command",
      message: "The AI requests permission to execute a PowerShell command.",
      detail: "Working directory: " + root + "\n\n" + args.command + "\n\nCommands run with your Windows user permissions and may affect files outside the project."
    });
    if (answer.response !== 0) return "User denied command.";
    return new Promise(resolve => {
      execFile("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", args.command], {
        cwd: root, timeout: 90000, windowsHide: true, maxBuffer: 1024 * 1024
      }, (error, stdout, stderr) => {
        resolve((stdout || "") + "\n" + (stderr || "") + (error ? "\nExit/error: " + error.message : "\nCommand completed."));
      });
    });
  }
  if (PLUGIN_TOOLS.some(tool => tool.function.name === name)) return executePlugin(name, args, { apiKey: providerKeys.openai, openaiApiKey: providerKeys.openai || "", exaApiKey: providerKeys.exa || process.env.EXA_API_KEY || "", tavilyApiKey: providerKeys.tavily || process.env.TAVILY_API_KEY || "", meshyApiKey: providerKeys.meshy || process.env.MESHY_API_KEY || "", picturesDir: app.getPath("pictures"), projectRoot: root, userDataDir: app.getPath("userData"), confirmOpenAIEmbedding: async chunkCount => { const approval = await dialog.showMessageBox(mainWindow, { type: "warning", buttons: ["Send to OpenAI", "Cancel"], defaultId: 1, cancelId: 1, title: "Approve external research embeddings", message: "Local Ollama embeddings are unavailable. Allow sending research text/query to OpenAI?", detail: "OpenAI text-embedding-3-small will receive " + chunkCount + " text item(s). API usage may incur charges. No data is sent unless you approve this prompt." }); return approval.response === 0; } });
  throw new Error("Unknown tool: " + name);
}

const BOT_LIBRARY_FILE = path.join(app.getPath("userData"), "bot-library.json");
function loadBotLibrary() {
  try {
    const items = JSON.parse(fsSync.readFileSync(BOT_LIBRARY_FILE, "utf8"));
    return Array.isArray(items) ? items.slice(0, 100) : [];
  } catch (error) { if (error.code !== "ENOENT") console.error("Bot library load failed:", error.message); return []; }
}
function saveBotLibrary(items) {
  if (!Array.isArray(items) || items.length > 100) throw new Error("Bot library supports up to 100 saved launch profiles.");
  const clean = items.map(item => {
    const id = String(item.id || "").trim().slice(0, 80);
    const name = String(item.name || "").trim().slice(0, 80);
    const command = String(item.command || "").trim();
    const project = String(item.project || "NewProject").trim();
    if (!id || !name || !command || command.length > 4000 || !/^[a-zA-Z0-9 _.-]{1,80}$/.test(project)) throw new Error("Each profile needs a name, valid project folder and command (max 4000 characters).");
    return { id, name, command, project, category: String(item.category || "Custom").slice(0, 40) };
  });
  fsSync.mkdirSync(path.dirname(BOT_LIBRARY_FILE), { recursive: true });
  const temp = BOT_LIBRARY_FILE + ".tmp";
  fsSync.writeFileSync(temp, JSON.stringify(clean, null, 2), "utf8");
  fsSync.renameSync(temp, BOT_LIBRARY_FILE);
  return clean;
}
ipcMain.handle("bot-library:load", () => loadBotLibrary());
ipcMain.handle("bot-library:save", (_event, items) => saveBotLibrary(items));

let botProcess = null;
let botSender = null;
function sendBotLog(message) {
  if (botSender && !botSender.isDestroyed()) botSender.send("bot:log", String(message));
}
ipcMain.handle("bot:start", async (event, input = {}) => {
  if (botProcess) throw new Error("A background process is already running.");
  const command = String(input.command || "").trim();
  const project = String(input.cwd || "NewProject").trim();
  if (!command || command.length > 4000) throw new Error("Enter a command between 1 and 4000 characters.");
  if (!/^[a-zA-Z0-9 _.-]{1,80}$/.test(project)) throw new Error("Invalid project folder name.");
  const cwd = safePath(PROJECTS_ROOT, project);
  const stat = await fs.stat(cwd).catch(() => null);
  if (!stat || !stat.isDirectory()) throw new Error("Selected project folder does not exist.");
  const approval = await dialog.showMessageBox(mainWindow, {
    type: "warning", buttons: ["Run command", "Cancel"], defaultId: 1, cancelId: 1,
    title: "Approve background process",
    message: "Allow this command to run in the selected project?",
    detail: "Project: " + cwd + "\n\nCommand: " + command + "\n\nThe command runs with your Windows account permissions. Only run commands you trust."
  });
  if (approval.response !== 0) return { started: false, cancelled: true };
  if (botProcess) throw new Error("Another background process started while approval was open.");
  botSender = event.sender;
  const child = spawn("powershell.exe", ["-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", command], {
    cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"]
  });
  botProcess = child;
  sendBotLog("Started in " + cwd + "\n> " + command + "\n");
  child.stdout.on("data", data => sendBotLog(data.toString()));
  child.stderr.on("data", data => sendBotLog(data.toString()));
  child.on("error", error => {
    sendBotLog("\nProcess error: " + error.message + "\n");
    if (botProcess === child) { botProcess = null; botSender = null; }
  });
  child.on("close", (code, signal) => {
    sendBotLog("\nProcess exited. Code: " + code + (signal ? ", signal: " + signal : "") + "\n");
    if (botProcess === child) { botProcess = null; botSender = null; }
  });
  return { started: true, pid: child.pid };
});
ipcMain.handle("bot:stop", async () => {
  if (!botProcess) return { stopped: false, message: "No background process is running." };
  const pid = botProcess.pid;
  if (process.platform === "win32" && pid) {
    await new Promise(resolve => execFile("taskkill.exe", ["/PID", String(pid), "/T", "/F"], { windowsHide: true, timeout: 10000 }, () => resolve()));
  } else {
    botProcess.kill("SIGTERM");
  }
  return { stopped: true, pid };
});

ipcMain.handle("studio:generate3d", async (event, input = {}) => {
  const description = String(input.description || "").trim();
  const with3dModel = input.with3dModel === true;
  if (description.length < 20 || description.length > 3000) throw new Error("Describe the website in 20 to 3000 characters.");
  const openai = getProviderConfig("openai");
  if (!openai.apiKey) throw new Error("Save an OpenAI API key under Providers & API keys first.");
  const siteDir = path.join(app.getPath("documents"), "3d-sites", "site-" + Date.now());
  await fs.mkdir(siteDir, { recursive: true });
  let modelContext = "";
  try {
    if (with3dModel) {
      if (!providerKeys.meshy && !process.env.MESHY_API_KEY) throw new Error("Save your Meshy API key under Providers & API keys before enabling 3D model generation.");
      event.sender.send("studio:status", "Generating 3D model with Meshy. This may use credits…");
      const result = await executePlugin("generate_3d_model", { prompt: description, art_style: "realistic" }, {
        meshyApiKey: providerKeys.meshy || process.env.MESHY_API_KEY,
        projectRoot: siteDir
      });
      const match = String(result).match(/GLB saved to:\s*(.+?)\s*\(Task/);
      if (!match) throw new Error("Meshy finished, but the GLB file path could not be located.");
      await fs.copyFile(match[1], path.join(siteDir, "model.glb"));
      modelContext = "A GLB model file named model.glb is present beside index.html. Load it using Three.js GLTFLoader and add OrbitControls.";
    }
    event.sender.send("studio:status", "Generating website code with OpenAI…");
    const response = await fetch(openai.baseUrl.replace(/\/+$/, "") + "/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + openai.apiKey },
      body: JSON.stringify({
        model: "gpt-4o",
        messages: [
          { role: "system", content: "You are an expert 3D web developer. Return one complete HTML document only. Use Tailwind CDN and Three.js via ES modules. If a model.glb file is present, load it with GLTFLoader and provide OrbitControls. Make a responsive, polished website. No markdown fences or explanations." },
          { role: "user", content: "Build a complete interactive 3D website: " + description + ". " + modelContext }
        ],
        temperature: 0.4
      }),
      signal: AbortSignal.timeout(120000)
    });
    const raw = await response.text();
    let data;
    try { data = JSON.parse(raw); } catch { throw new Error("OpenAI returned an unreadable response (HTTP " + response.status + ")."); }
    if (!response.ok) throw new Error("Website generation failed (HTTP " + response.status + "): " + (data.error?.message || "Unknown API error"));
    let html = data.choices?.[0]?.message?.content;
    if (typeof html !== "string") throw new Error("OpenAI did not return website HTML.");
    html = html.trim().replace(/^\x60{3}(?:html)?\s*/i, "").replace(/\s*\x60{3}$/i, "");
    const lowerHtml = html.toLowerCase();
    if (html.length > 2 * 1024 * 1024 || !lowerHtml.includes("<html") || !lowerHtml.includes("<body")) throw new Error("Generated output is not a valid HTML document or exceeds 2 MB.");
    await fs.writeFile(path.join(siteDir, "index.html"), html, { encoding: "utf8", flag: "wx" });
    event.sender.send("studio:status", "Website saved. Opening isolated preview…");
    const preview = new BrowserWindow({
      width: 1180, height: 820, minWidth: 800, minHeight: 600,
      title: "CYBERSPACE 3D Website Studio",
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true }
    });
    preview.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    preview.webContents.on("will-navigate", (navigationEvent, url) => {
      if (!url.startsWith("file://")) navigationEvent.preventDefault();
    });
    await preview.loadFile(path.join(siteDir, "index.html"));
    return { success: true, siteDir, htmlFile: path.join(siteDir, "index.html"), with3dModel };
  } catch (error) {
    throw new Error("3D Website Studio: " + error.message + " Site folder: " + siteDir);
  }
});

const CODING_AGENTS = {
  claude: { name: "Claude Code", command: "claude", install: "irm https://claude.ai/install.ps1 | iex", source: "https://code.claude.com/docs/en/setup" },
  codex: { name: "OpenAI Codex CLI", command: "codex", install: "npm install -g @openai/codex", source: "https://github.com/openai/codex" },
  gemini: { name: "Gemini CLI", command: "gemini", install: "npm install -g @google/gemini-cli", source: "https://github.com/google-gemini/gemini-cli" },
  opencode: { name: "OpenCode CLI", command: "opencode", install: "npm install -g @opencode/cli", source: "https://opencode.ai/docs" }
};
ipcMain.handle("agents:status", async () => {
  const results = {};
  await Promise.all(Object.entries(CODING_AGENTS).map(([id, agent]) => new Promise(resolve => {
    execFile("powershell.exe", ["-NoProfile", "-Command", agent.command + " --version"], { timeout: 12000, windowsHide: true, maxBuffer: 256 * 1024 }, (error, stdout, stderr) => {
      results[id] = { installed: !error, version: (stdout || stderr || "").trim().split(/\r?\n/)[0].slice(0, 160) };
      resolve();
    });
  })));
  return results;
});
ipcMain.handle("agents:install", async (_event, id) => {
  const agent = CODING_AGENTS[String(id || "")];
  if (!agent) throw new Error("Unknown coding agent.");
  const answer = await dialog.showMessageBox(mainWindow, {
    type: "warning", buttons: ["Install", "Cancel"], defaultId: 1, cancelId: 1,
    title: "Approve coding agent installation",
    message: "Install " + agent.name + " on this Windows user account?",
    detail: "Official installation command:\n" + agent.install + "\n\nSource: " + agent.source + "\n\nThis downloads software and may install files globally for your Windows user. No administrator access is requested."
  });
  if (answer.response !== 0) return { cancelled: true, output: "Installation cancelled." };
  return new Promise(resolve => {
    execFile("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", agent.install + "; if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; " + agent.command + " --version"], {
      timeout: 600000, windowsHide: true, maxBuffer: 2 * 1024 * 1024
    }, (error, stdout, stderr) => {
      resolve({ success: !error, output: ((stdout || "") + "\n" + (stderr || "") + (error ? "\nInstallation error: " + error.message : "")).trim() });
    });
  });
});

ipcMain.on("chat:send", async (event, payload = {}) => {
  const selectedModel = String(payload.selectedModel || "");
  const parsedSelection = selectedModel.includes(":") ? selectedModel.split(/:(.+)/) : [];
  const providerId = payload.providerId || parsedSelection[0] || "google";
  const model = payload.model || parsedSelection[1] || "auto";
  const messages = payload.messages;
  const project = payload.project;
  const enabledPlugins = Array.isArray(payload.enabledPlugins) ? payload.enabledPlugins.filter(id => PLUGIN_TOOLS.some(t => t.function.name === id)).slice(0, 10) : [];
  const pluginNames = new Set(PLUGIN_TOOLS.map(t => t.function.name));
  const lastUserText = String([...(Array.isArray(payload.messages) ? payload.messages : [])].reverse().find(m => m?.role === "user")?.content || "");
  const wantsCodingTools = /\b(code|coding|program|debug|bug|fix|refactor|build|create|implement|edit|write file|read file|terminal|command|python|javascript|typescript|react|node|npm|electron|sql|api|database|deploy|compile|test|run)\b/i.test(lastUserText);
  const wantsResearchTools = /\b(search|research|latest|current|today|news|source|citation|compare|look up|find online|website|url|browse)\b/i.test(lastUserText);
  const quickChatMode = !wantsCodingTools && !wantsResearchTools && !lastUserText.includes("ATTACHED FILE:");
  const activeTools = quickChatMode ? [] : TOOLS.filter(t => !pluginNames.has(t.function.name)).concat(PLUGIN_TOOLS.filter(t => enabledPlugins.includes(t.function.name)));
  const sender = event.sender;
  const emit = (channel, data) => { if (!sender.isDestroyed()) sender.send(channel, data); };
  if (!model || !Array.isArray(messages) || !project) { emit("chat:error", "Missing model, messages, or active project."); return; }
  let providerConfig;
  try {
    providerConfig = getProviderConfig(providerId);
    if (!providerConfig.apiKey) throw new Error("Add an API key for " + providerConfig.name + " in Providers & API keys.");

  } catch (error) { emit("chat:error", error.message); return; }
  try {
    const conversation = messages.map(m => ({ ...m }));
    const system = {
      role: "system",
      content: quickChatMode
        ? "You are DEHIAGPT, a fast and capable AI assistant. Answer the user's question directly and accurately. Be concise by default, but explain when needed. Do not claim to browse, run code, or modify files. If a task requires those capabilities, explain that you can switch to the coding or research workflow."
        : "You are DEHIAGPT, an AI software engineering assistant. Work only inside the active project root. Inspect before editing, make focused changes, back up existing files, and run tests when appropriate. Terminal commands require explicit user approval. Never claim success without tool output. For research, search first, read the strongest sources, cite only pages actually read, and do not invent facts or citations. Use Python only when it materially improves the result."
    };
    if (!conversation.some(m => m.role === "system")) conversation.unshift(system);

    if (providerId === "anthropic") {
      const systemText = conversation.filter(m => m.role === "system").map(m => m.content).join("\n\n") + "\n\nAnthropic direct mode is chat-only in this version. You cannot call local project or terminal tools; do not claim to have changed files.";
      const anthropicMessages = conversation.filter(m => m.role === "user" || m.role === "assistant")
        .map(m => ({ role: m.role, content: String(m.content || "") }));
      const response = await fetch(providerConfig.baseUrl + "/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": providerConfig.apiKey, "anthropic-version": "2023-06-01", Accept: "text/event-stream" },
        body: JSON.stringify({ model, max_tokens: 4096, stream: true, system: systemText, messages: anthropicMessages })
      });
      if (!response.ok) throw new Error("Anthropic request failed: HTTP " + response.status + " " + await response.text());
      emit("chat:info", { routedVia: providerConfig.name, model, providerId });
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "", answer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/); buffer = lines.pop() || "";
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          try {
            const packet = JSON.parse(line.slice(5).trim());
            const delta = packet.delta?.text;
            if (packet.type === "content_block_delta" && typeof delta === "string") {
              answer += delta; emit("chat:chunk", delta);
            }
          } catch {}
        }
      }
      if (answer) conversation.push({ role: "assistant", content: answer });
      emit("chat:history", conversation);
      emit("chat:done");
      return;
    }

    for (let step = 0; step < MAX_AGENT_STEPS; step++) {
      const response = await fetch(providerConfig.baseUrl + "/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + providerConfig.apiKey, Accept: "text/event-stream" },
        body: JSON.stringify({ model, stream: true, messages: conversation, ...(activeTools.length ? { tools: activeTools, tool_choice: "auto" } : { tool_choice: "none" }), max_tokens: quickChatMode ? 1536 : 4096, temperature: 0.2 })
      });
      if (!response.ok) throw new Error(providerConfig.name + " request failed: HTTP " + response.status + " " + await response.text());
      const routedVia = response.headers.get("x-routed-via");
      emit("chat:info", { routedVia: routedVia || providerConfig.name, model, providerId });
      if (!response.body) throw new Error("Provider returned an empty response stream.");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "", assistantText = "";
      const toolCalls = [];
      const processLine = line => {
        if (!line.startsWith("data:")) return;
        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") return;
        let packet;
        try { packet = JSON.parse(data); } catch { return; }
        const delta = packet.choices?.[0]?.delta || {};
        if (typeof delta.content === "string") {
          assistantText += delta.content;
          emit("chat:chunk", delta.content);
        }
        for (const part of (delta.tool_calls || [])) {
          const index = part.index ?? 0;
          if (!toolCalls[index]) toolCalls[index] = { id: "", type: "function", function: { name: "", arguments: "" } };
          if (part.id) toolCalls[index].id += part.id;
          if (part.function?.name) toolCalls[index].function.name += part.function.name;
          if (part.function?.arguments) toolCalls[index].function.arguments += part.function.arguments;
        }
      };
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || "";
        for (const line of lines) processLine(line);
      }
      if (buffer) processLine(buffer);

      const validCalls = toolCalls.filter(Boolean);
      if (validCalls.length) {
        conversation.push({ role: "assistant", content: assistantText || null, tool_calls: validCalls });
        // Read-only tools can run together when adjacent in the model's call list.
        // Writes, terminal commands and approval-gated analysis remain sequential.
        const parallelSafeTools = new Set(["list_files", "read_file", "web_search", "exa_search", "tavily_search", "recall_research"]);
        const executeOne = async call => {
          const toolName = call.function.name;
          let args = {};
          try {
            args = JSON.parse(call.function.arguments || "{}");
            if (pluginNames.has(toolName) && !enabledPlugins.includes(toolName)) throw new Error("This plugin is disabled in the current chat.");
            if (pluginNames.has(toolName)) emit("chat:plugin-start", { id: call.id, name: toolName, args });
            const result = await executeTool(toolName, args, project);
            if (pluginNames.has(toolName)) emit("chat:plugin-end", { id: call.id, name: toolName, result: String(result).slice(0, 12000) });
            return { role: "tool", tool_call_id: call.id, content: String(result).slice(0, 30000) };
          } catch (error) {
            const result = "Tool error: " + error.message;
            if (pluginNames.has(toolName)) emit("chat:plugin-end", { id: call.id, name: toolName, result });
            return { role: "tool", tool_call_id: call.id, content: result };
          }
        };
        for (let i = 0; i < validCalls.length;) {
          const name = validCalls[i].function.name;
          if (parallelSafeTools.has(name)) {
            const batch = [];
            while (i < validCalls.length && parallelSafeTools.has(validCalls[i].function.name)) batch.push(validCalls[i++]);
            const results = await Promise.all(batch.map(executeOne));
            conversation.push(...results);
          } else {
            conversation.push(await executeOne(validCalls[i++]));
          }
        }
        continue;
      }
      if (assistantText) conversation.push({ role: "assistant", content: assistantText });
      emit("chat:history", conversation);
      emit("chat:done");
      return;
    }
    emit("chat:chunk", "\n\n[Agent reached the " + MAX_AGENT_STEPS + "-step tool limit. Send a follow-up to continue.]");
    emit("chat:done");
  } catch (error) {
    emit("chat:error", String(error.message || error));
  }
});

let providerStore = [];
let providerKeys = {};
const KEYS_FILE = path.join(app.getPath("userData"), "user-keys.json");
const PROVIDER_STORE = path.join(app.getPath("userData"), "providers.enc");
function loadKeys() {
  if (!fsSync.existsSync(KEYS_FILE)) return {};
  if (!safeStorage.isEncryptionAvailable()) throw new Error("Windows secure credential storage is unavailable.");
  try {
    const encryptedStore = JSON.parse(fsSync.readFileSync(KEYS_FILE, "utf8"));
    const store = {};
    for (const [provider, encHex] of Object.entries(encryptedStore)) {
      store[provider] = safeStorage.decryptString(Buffer.from(encHex, "hex"));
    }
    return store;
  } catch (error) {
    console.error("Failed to decrypt provider keys:", error.message);
    throw new Error("Could not decrypt saved provider keys. Existing encrypted data was left untouched.");
  }
}
function saveKey(provider, key) {
  if (!safeStorage.isEncryptionAvailable()) throw new Error("Windows secure credential storage is unavailable; key was not saved.");
  const current = { ...providerKeys };
  if (key) current[provider] = String(key);
  else delete current[provider];
  const encryptedStore = {};
  for (const [name, value] of Object.entries(current)) encryptedStore[name] = safeStorage.encryptString(value).toString("hex");
  fsSync.writeFileSync(KEYS_FILE, JSON.stringify(encryptedStore, null, 2), { mode: 0o600 });
  providerKeys = current;
}
async function loadProviderStore() {
  providerKeys = loadKeys();
  try {
    if (!safeStorage.isEncryptionAvailable()) return;
    providerStore = JSON.parse(safeStorage.decryptString(await fs.readFile(PROVIDER_STORE)));
    providerStore = providerStore.filter(item => item.id !== "freellmapi");
    if (providerKeys.freellmapi) saveKey("freellmapi", "");
    // Migrate keys from the earlier combined provider store into the dedicated encrypted key store.
    let migrated = false;
    for (const item of providerStore) {
      if (item.apiKey && !providerKeys[item.id]) { providerKeys[item.id] = item.apiKey; migrated = true; }
      delete item.apiKey;
    }
    if (migrated) {
      const encrypted = {};
      for (const [name, value] of Object.entries(providerKeys)) encrypted[name] = safeStorage.encryptString(value).toString("hex");
      fsSync.writeFileSync(KEYS_FILE, JSON.stringify(encrypted, null, 2), { mode: 0o600 });
      await persistProviderStore();
    }
  } catch (error) { if (error.code !== "ENOENT") console.error("Provider store load failed:", error.message); providerStore = []; }
}
async function persistProviderStore() {
  if (!safeStorage.isEncryptionAvailable()) throw new Error("Windows secure credential storage is unavailable; key was not saved.");
  await fs.mkdir(path.dirname(PROVIDER_STORE), { recursive: true });
  await fs.writeFile(PROVIDER_STORE, safeStorage.encryptString(JSON.stringify(providerStore)));
}
function getProviderConfig(id) {
  const template = PROVIDERS[id];
  const saved = providerStore.find(x => x.id === id);
  if (!template && !saved?.custom) throw new Error("Unknown provider: " + id);
  return {
    id, name: saved?.name || template?.name || id,
    baseUrl: (saved?.baseUrl || template?.baseUrl || "").replace(/\/+$/, ""),
    apiKey: providerKeys[id] || "",
    compatible: template ? template.compatible : true,
    models: saved?.models || template?.models || []
  };
}
function getPublicProviders() {
  const builtins = Object.entries(PROVIDERS).map(([id, p]) => {
    const cfg = getProviderConfig(id);
    return { id, name: cfg.name, baseUrl: cfg.baseUrl, configured: Boolean(cfg.apiKey), compatible: cfg.compatible, models: cfg.models };
  });
  const custom = providerStore.filter(x => x.custom).map(x => ({
    id: x.id, name: x.name, baseUrl: x.baseUrl, configured: Boolean(providerKeys[x.id]), compatible: true, custom: true, models: x.models || []
  }));
  return builtins.concat(custom);
}
ipcMain.handle("keys:save", async (_event, { provider, key }) => {
  const id = String(provider || "").trim();
  if (!id || id.length > 120) throw new Error("Invalid provider ID.");
  saveKey(id, String(key || "").trim());
  return true;
});
ipcMain.handle("keys:list", async () => Object.fromEntries(Object.keys(providerKeys).map(id => [id, true])));
ipcMain.handle("providers:list", () => getPublicProviders());
ipcMain.handle("providers:save", async (_event, input) => {
  const template = String(input?.template || "");
  const custom = template === "custom";
  const id = custom ? String(input.id || "") : template;
  if ((!custom && !PROVIDERS[id]) || (custom && !/^custom-[a-zA-Z0-9-]{4,80}$/.test(id))) throw new Error("Invalid provider selection.");
  const name = String(input.name || "").trim().slice(0, 80);
  const baseUrl = String(input.baseUrl || "").trim().replace(/\/+$/, "");
  if (!name || !/^https?:\/\//i.test(baseUrl)) throw new Error("Enter a provider name and a valid HTTP(S) base URL.");
  const apiKey = String(input.apiKey || "").trim();
  const existing = providerStore.find(x => x.id === id);
  const models = Array.isArray(input.models) ? input.models.slice(0, 100).map(m => ({
    id: String(m.id || "").trim().slice(0, 180), name: String(m.name || m.id || "").trim().slice(0, 180)
  })).filter(m => m.id) : [];
  if (!apiKey && !providerKeys[id]) throw new Error("Enter an API key before saving.");
  if (apiKey) saveKey(id, apiKey);
  const record = { id, template: custom ? "custom" : id, custom, name, baseUrl, models };
  if (existing) providerStore = providerStore.map(x => x.id === id ? record : x); else providerStore.push(record);
  await persistProviderStore();
  return { id, name };
});
ipcMain.handle("providers:delete", async (_event, id) => {
  providerStore = providerStore.filter(x => x.id !== id);
  saveKey(id, "");
  await persistProviderStore();
  return true;
});
ipcMain.handle("providers:test", async (_event, id) => {
  const cfg = getProviderConfig(id);
  if (!cfg.apiKey) throw new Error("No API key is saved for this provider.");
  const headers = id === "anthropic"
    ? { "x-api-key": cfg.apiKey, "anthropic-version": "2023-06-01" }
    : { Authorization: "Bearer " + cfg.apiKey };
  const response = await fetch(cfg.baseUrl + "/models", { headers });
  if (!response.ok) throw new Error("Provider returned HTTP " + response.status + ": " + (await response.text()).slice(0, 500));
  const data = await response.json();
  const discovered = (data.data || data.models || []).map(x => ({ id: x.id || x.name, name: x.name || x.id })).filter(x => x.id);
  const saved = providerStore.find(x => x.id === id);
  if (saved && discovered.length) {
    const merged = new Map([...(saved.models || []), ...discovered].map(x => [x.id, x]));
    saved.models = [...merged.values()];
    await persistProviderStore();
  }
  return { modelCount: discovered.length || cfg.models.length };
});

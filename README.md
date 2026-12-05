# DEHIAGPT

DEHIAGPT is a Windows-first AI coding workspace built with Electron, React and Vite. It combines chat-based coding assistance with a local project workspace, provider configuration, approval-gated terminal/Python execution, web research tools and local research memory.

## Requirements

- Windows 10 or later (primary supported target)
- Node.js 20 or later and npm
- A compatible AI provider API key, or a locally hosted OpenAI-compatible API endpoint

## Development

```bash
npm install
npm run dev
```

`npm run dev` builds the React interface and launches the Electron desktop application.

## Build a Windows installer

```bash
npm run dist
```

The installer output is written to `release/`. Build artifacts and dependencies are intentionally excluded from Git.

## AI providers

Configure a supported provider from **Providers & API keys** in the app. API keys are stored using Electron `safeStorage` where the operating system supports it. A custom OpenAI-compatible endpoint can also be configured. The default local router endpoint is `http://127.0.0.1:31415/v1`; configure a matching key/provider before requesting models.

## Local data and permissions

Project files are stored in the sibling `projects` directory relative to the application source during development. Chat history and research-memory indexes are stored in Electron's per-user application data directory. Python and terminal commands require an explicit Windows confirmation dialog because they execute with the current Windows user's permissions. Review commands before approving them.

Research embeddings prefer a local Ollama endpoint. Sending text to OpenAI for embeddings requires a separate in-app confirmation and may incur API charges. Image and 3D generation integrations may also require paid provider credits; use them only when explicitly requested.

## Current limitations

- DEHIAGPT is a desktop Electron application, not a browser-hosted ChatGPT clone. Native filesystem, terminal and secure-storage features require the desktop app.
- Scanned PDFs without selectable text need OCR; OCR is not included yet.
- Provider quotas, API availability and model names are controlled by the respective providers.
- The application has not yet undergone a formal security audit or signed Windows code-signing release.

## Project structure

- `main.js` — Electron main process and IPC handlers
- `preload.js` — restricted renderer bridge
- `src/` — React interface
- `plugins/` — web research and generation integrations
- `research-memory.js` — local semantic research memory
- `pdf-extractor.js` — PDF text extraction
- `providers.js` — provider definitions

## License

Copyright (c) BINBAWY TECH UG. All rights reserved. No license to redistribute or commercially reuse this source is granted by this repository. Contact the owner for licensing terms.

# DEHIAGPT

DEHIAGPT is a Windows-first AI coding workspace built with Electron, React and Vite.

## Windows installation

Download and run **DEHIAGPT-1.0.0-Setup.exe**. The installer packages the Electron runtime and the application's production Node dependencies. Users do not need to install Node.js, npm, Electron, React, Vite, or run `npm install` to use the installed desktop app.

The installer creates Start Menu and optional desktop shortcuts, supports a per-user install, and can launch DEHIAGPT when setup finishes.

## Optional integrations

These are not bundled because they are independent runtimes or services and may require separate downloads, sign-in, storage, or provider accounts:

- **Python 3.11+** — required only for the Python execution feature. Install Python and enable the Python launcher/PATH, or use the configured Python 3.11 location.
- **Ollama** — optional local model runtime. Install separately and download a model that fits your PC.
- **Claude Code, Codex CLI, Gemini CLI** — optional coding agents. They can be installed from the in-app Coding agents panel after reviewing the installer prompt.
- **AI provider account and API key** — required for hosted model access. Provider usage may incur charges; DEHIAGPT does not include paid API credits.
- **Internet connection** — required for hosted models, provider downloads, and online research integrations.

## Development

Requires Node.js 20+ and npm:

```bash
npm ci
npm run dev
```

Build the Windows installer:

```bash
npm run dist
```

The installer is written to `release/`.

## Local data and permissions

Project files, chat history, provider configuration, and research memory are stored locally in the user's Windows profile. Provider keys are encrypted with Electron `safeStorage` when Windows secure storage is available. Python and terminal commands require an explicit approval dialog because they execute with the current Windows user's permissions.

## Current limitations

- DEHIAGPT is a desktop application; it is not the browser-hosted edition.
- Python, Ollama, coding-agent CLIs, and provider accounts are optional integrations and are not included in the installer.
- Scanned PDFs without selectable text require OCR; OCR is not included.
- The application has not undergone a formal security audit or signed Windows code-signing release.

## License

Copyright (c) BINBAWY TECH UG. All rights reserved. No license to redistribute or commercially reuse this source is granted. Contact the owner for licensing terms.

## Coding agents

The Coding agents panel can detect and offer an approval-gated installation for:

- Claude Code
- OpenAI Codex CLI
- Gemini CLI
- OpenCode CLI (open source)

OpenCode's official CLI package is installed with `npm install -g @opencode/cli`. After installation, run `opencode` in a project and connect a supported model provider from its own interface. OpenCode is a separate tool; it is not bundled into DEHIAGPT and may require its own provider credentials or usage charges. Review its permissions before allowing it to edit files or run commands.

Official documentation: https://opencode.ai/docs



## Production workspace tools

The desktop workspace includes a nested project explorer, a lightweight text editor, file creation, and approval-gated file deletion. Existing files are backed up when saved. The explorer hides dependency and Git internals by default.

The Git panel provides repository status, staged and unstaged diff review, recent commits, and native-confirmation commits of files already staged by the user. It does not automatically stage changes.

The Bot Runner includes quick presets for build, test, lint, Git status, and Python test commands. Selecting a preset only fills the command field; execution still requires the user to start the process and approve the Windows confirmation dialog. Commands run with the current Windows account permissions.

Project file access validates paths against the selected workspace and checks resolved paths to prevent symbolic-link traversal outside the project. Folder deletion is not exposed in the UI; only regular files can be deleted, after native confirmation.


## Google sign-in and cloud synchronization

The hosted browser app uses Supabase Auth with Google OAuth and PKCE. After sign-in, conversations are synchronized to the user's own account. Provider API keys added through the browser are sent directly to the authenticated DEHIAGPT Edge Function and encrypted with AES-256-GCM before storage. Plaintext provider keys are never returned by the API.

### Vercel environment variables

Set these for Production, Preview and Development as appropriate:

- `VITE_SUPABASE_URL=https://fygtqppgzloycrtesumr.supabase.co`
- `VITE_SUPABASE_PUBLISHABLE_KEY=<Supabase publishable key>` (or `VITE_SUPABASE_ANON_KEY` for a legacy anon key)

These are public client configuration values. Never place the Supabase service-role key or vault master key in Vite or any `VITE_*` variable.

### Supabase Google OAuth configuration

1. In Supabase Dashboard, open Authentication → Providers → Google and enable Google.
2. Create a Google OAuth 2.0 Web application client in Google Auth Platform.
3. Add the hosted app origin (for example `https://dehiagpt.vercel.app`) to Authorized JavaScript origins.
4. Copy the Supabase Google callback URL shown in the provider settings into Google's Authorized redirect URIs.
5. Save the Google Client ID and Client Secret in the Supabase Google provider settings.
6. In Authentication → URL Configuration, set the Site URL to the hosted app and add the exact hosted origin to the redirect allowlist. Add localhost only for development.

Google OAuth cannot complete until the project owner supplies and configures a valid Google OAuth Client ID and Client Secret in Supabase. These credentials must not be committed to this repository.

### Edge Function secrets

Set `DEHIAGPT_VAULT_MASTER_KEY` as a Supabase Edge Function secret. It must be exactly 32 cryptographically random bytes, represented as 64 hexadecimal characters. Keep the key outside the repository, Vercel frontend variables, and client code. Losing this key makes previously encrypted provider keys unrecoverable; rotate only with a planned re-encryption migration.

The Edge Function uses Supabase's built-in `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEYS`, and `SUPABASE_SECRET_KEYS` environment variables, with legacy `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` fallbacks. The secret/service-role key must remain server-side.
Generate a vault key locally in Windows PowerShell (do not paste it into chat or commit it):

```powershell
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
$vaultKey = [BitConverter]::ToString($bytes).Replace('-', '')
$vaultKey
```

Open [Supabase Edge Function Secrets](https://supabase.com/dashboard/project/fygtqppgzloycrtesumr/functions/secrets), add the key name `DEHIAGPT_VAULT_MASTER_KEY`, paste the generated value, and save. Supabase makes new secrets available to deployed functions without another deployment. Keep a secure offline backup of this key: existing encrypted provider credentials cannot be decrypted if it is lost.

### Cloud sync boundaries

- Cloud chat history is scoped by the authenticated Supabase user ID.
- Browser local cache is namespaced by user ID.
- Provider API keys are stored only as authenticated, server-encrypted ciphertext.
- Browser mode uses the cloud gateway for model requests. It does not expose local filesystem, terminal, Git or local coding-agent capabilities; those remain in the Windows desktop app.
- The Windows desktop app retains its local Windows secure-storage provider flow. Google OAuth web sync is hosted-browser functionality.

### Deployment verification

GitHub Actions builds the Vite web app and Windows NSIS installer. A green CI run and a successful hosted sign-in/provider/chat smoke test are required before marking a release production-ready.

# DEHIAGPT Web / PWA

This is the browser-first companion to the existing Electron desktop app. It is intentionally isolated under `web/` so the current desktop packaging and local desktop capabilities are preserved.

## Local development
```bash
cd web
npm install
npm run dev
```

## Production build
```bash
npm run build
```

Configure Vercel with the repository root directory set to `web`. The production deployment still requires the hosted authentication, encrypted BYOK vault, and AI gateway before chat can return model responses.

## PWA
The web app includes a web manifest, installable standalone display mode, app icon, and a service worker that caches the app shell. The service worker does not cache API requests or user conversations.

## Environment
The hosted backend integration will use public Supabase project URL/anon key in the browser and server-only secrets for encryption and provider routing. Never put provider API keys or the vault master key in Vite-prefixed variables.
# DEHIAGPT Web

An isolated browser edition of DEHIAGPT. The Electron desktop application remains at the repository root and is not changed by this web app.

## Stack

- React + Vite
- Supabase Auth (email/password)
- Vercel serverless API route
- Server-side OpenAI-compatible model proxy

## Local development

From this directory:

```bash
npm install
cp .env.example .env.local
npm run dev
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local` to enable sign-in. For local API testing, also set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `AI_PROVIDER`, `AI_API_KEY`, and `AI_MODEL` in the local server environment and run with Vercel's development server (`vercel dev`).

## Vercel project configuration

Create a separate Vercel project linked to this repository with Root Directory set to `web`. Build command: `npm run build`. Output directory: `dist`. The API route is `api/chat.js`.

Required environment variables:

- `VITE_SUPABASE_URL` — Supabase project URL (public)
- `VITE_SUPABASE_ANON_KEY` — Supabase anon/publishable key (public; protect data with Supabase Auth and RLS)
- `SUPABASE_URL` — server-side Supabase URL
- `SUPABASE_ANON_KEY` — server-side anon/publishable key used to verify the caller's session
- `AI_PROVIDER` — `gemini`, `groq`, `openrouter`, or `openai`
- `AI_API_KEY` — server-only provider credential
- `AI_MODEL` — model identifier supported by the chosen provider
- `AI_BASE_URL` — optional OpenAI-compatible base URL override

Never prefix `AI_API_KEY` with `VITE_`. Never commit real credentials.

## Current scope and release gates

This is a first authenticated prototype. Chat history is currently held in browser memory and is not synced to a database. It does not yet include subscriptions, per-user provider keys, durable rate limiting, usage metering, organization management, or abuse monitoring. Those must be designed before opening public registration or selling access.

Configure Supabase Email auth and email confirmation before public release. Add CAPTCHA/abuse protection, durable per-user rate limits and usage quotas before inviting external users. The API currently limits request count and payload size, validates the Supabase access token, and keeps the model key server-side, but an in-memory serverless deployment is not a durable rate limiter.

The web edition intentionally does not expose local filesystem, terminal, Python execution, desktop plugins, or Electron secure storage.

## CI

GitHub Actions builds this web directory on changes to the `web-edition` branch. The first build creates the dependency lockfile in the CI runner; a committed lockfile should be added before production deployment for fully reproducible installs.

# DEHIAGPT hosted backend

The browser app uses the Supabase project configured in Vercel environment variables:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

The `dehiagpt-api` Edge Function requires a valid Supabase user JWT (`verify_jwt=true)). It provides account-scoped provider and model operations and an OpenAI-compatible chat proxy. Provider credentials are encrypted with AES-256-GCM before being written to the private `dehiagpt` schema.

## Required server secret

Before enabling provider-key entry, configure `DEHIAGPT_VAULT_MASTER_KEY` in Supabase Edge Function secrets. It must be exactly 32 random bytes represented as 64 hexadecimal characters. Generate it locally, for example:

```powershell
$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
($bytes | ForEach-Object { $_.ToString("x2") }) -join ""
```

In the Supabase Dashboard, open Project Settings / Edge Functions / Secrets (or the Edge Functions secrets page), add the secret name and generated value, then redeploy the function. Keep the value in a password manager. Do not commit it, put it in Vercel, or send it in chat. If it is lost, encrypted provider keys cannot be decrypted.

The function intentionally fails closed with HTTP 503 for vault writes/chat until this secret exists. Do not accept API keys from users before configuring and testing it.

## Current limitations

- Chat currently uses the OpenAI-compatible `/chat/completions` API shape. Provider-specific adapters (including native Anthropic Messages API) and streaming are still pending.
- The browser account UI currently supports email/password sign-in and registration. Configure email confirmation and leaked-password protection in Supabase Auth before public launch.
- Provider key/model UI, conversation persistence, rate limits, usage metering, and automated security tests remain to be completed.
- The `dehiagpt` schema is intentionally not exposed to browser clients. Only the server Edge Function uses the service role to access it, and every query is filtered by the authenticated user ID.

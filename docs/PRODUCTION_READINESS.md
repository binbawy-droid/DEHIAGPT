# DEHIAGPT production readiness

DEHIAGPT is an Electron + React/Vite desktop AI workspace. This checklist tracks release evidence; it does not assert that any unchecked item is complete.

## Build and release gates
- [ ] Clean checkout succeeds with Node.js 22+ and `npm ci`.
- [ ] Unit tests, lint/type checks and Vite production build pass in CI.
- [ ] Windows NSIS installer builds from a tagged, reviewed commit.
- [ ] macOS/Linux packaging is tested on native runners before being advertised as supported.
- [ ] Installer is code-signed and update/distribution integrity is documented before public release.
- [ ] Crash reporting, app version, diagnostics and a support path are documented.

## Security and privacy
- [ ] Electron context isolation and sandboxing are enabled; renderer has no unrestricted Node.js access.
- [ ] Preload exposes a minimal allowlisted IPC API; every IPC handler validates input.
- [ ] Terminal, Python, filesystem and coding-agent actions remain approval-gated and scoped.
- [ ] Provider keys are stored with OS-backed secure storage; plaintext fallback is explicit and protected.
- [ ] No secrets, chat content or private documents are written to telemetry by default.
- [ ] PDF parsing and imported files are treated as untrusted input.
- [ ] External links use safe shell handling and navigation restrictions.
- [ ] Dependency and vulnerability review is recorded for each release.

## Product and operations
- [ ] BYOK provider setup, model selection, timeout, retry and quota errors tested.
- [ ] Offline/no-provider behavior and recovery tested.
- [ ] Chat persistence, export, deletion and backup behavior documented.
- [ ] Accessibility, keyboard navigation and small-screen behavior checked.
- [ ] Release notes, rollback/reinstall steps and known limitations published.

Production release requires owner approval. CI builds and tests only; it must not publish installers, upload releases, spend money or send external communications.

# Cloudflare configuration

## Worker location

The auth + EFBD Worker lives in `workers/interdead-auth/`. Its entry point and Cloudflare bindings are defined in `wrangler.toml`.

## Required bindings and variables

The Worker expects the following bindings and environment variables to be configured in Cloudflare:

- `INTERDEAD_CORE`: D1 binding to the shared `interdead_core` database.
- `IDENTITY_KV`: KV binding for EFBD trigger logs and session state (when enabled).
- `IDENTITY_DISCORD_CLIENT_ID`, `IDENTITY_DISCORD_CLIENT_SECRET`, `IDENTITY_DISCORD_REDIRECT_URI`: Discord OAuth credentials.
- `IDENTITY_JWT_SECRET`: Secret used to sign OAuth state and session cookies.
- `EFBD_API_BASE`: Optional override if EFBD is hosted elsewhere.

## Wrangler highlights

- `name`: `interdead-auth`
- `main`: `src/worker.js`
- `routes`: custom domain route for `api.interdead.zhovten.games`
- `d1_databases`: binds `INTERDEAD_CORE` to the shared `interdead_core` database

Secrets such as `IDENTITY_DISCORD_CLIENT_SECRET` are set in Cloudflare, not in the repo.

## Deploy command

Run deployments from the Worker directory:

```bash
npx wrangler deploy --config wrangler.toml
```

## Runtime configuration

The Hugo site provides API base URL defaults in `config/_default/config.toml`, which are selected at runtime in `themes/InterDead/layouts/partials/head.html` and exposed as `window.__INTERDEAD_CONFIG__`. This is how the frontend knows where the Worker lives per environment.

## Pages canonical host and preview indexing

The static `_headers` file uses an exact hostname for
`interdead.pages.dev` and a named host placeholder for its preview aliases.
Both request `X-Robots-Tag: noindex`; the public custom domain is excluded.
Noindex is a crawler directive, not access control. Restrict preview access
separately when the content requires it.

Configure the canonical hostname redirect in Cloudflare **Bulk Redirects**
at account scope, independently of Pages builds. Use the exact source host
`interdead.pages.dev`, destination `https://interdead.zhovten.games`,
status 308, preserve query string and path suffix, enable subpath matching,
and leave **Include subdomains** disabled. This preserves independent preview
aliases and avoids a redirect loop on the custom domain. Enable the rule only
with an authorized operator decision; confirm the custom domain is active
and test the root, a nested path with a query, and the custom domain. To roll
back this host-level change, disable the separately identified Bulk Redirect
rule. Do not add a catch-all path redirect to Pages `_redirects`.

PDA responses are public static JSON under `/game/pda/`. Their scoped
security and cross-origin headers remain independent of preview indexing.
Verify the actual deployment on the public custom domain after release.

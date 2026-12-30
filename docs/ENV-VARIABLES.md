# Environment Variables Registry

Names only. Never store secret values in Git, docs, or `.env.example`.

| Variable | Scope | Required | Purpose |
| --- | --- | --- | --- |
| `PORT` | Runtime | No | HTTP listen port (default `4340`). |
| `MSWIKI_SITE_NAME` | Runtime | No | Display title shown in the shell and federation descriptor. |
| `MSWIKI_PUBLIC_URL` | Runtime | No | Canonical public origin for `/sitemap.xml`, JSON-LD, and federation callbacks. |
| `MSWIKI_DB_PATH` | Runtime | No | Explicit SQLite database file path (defaults to `.local-data/mswiki.sqlite`). |
| `MSWIKI_DATA_DIR` | Runtime | No | Local data directory for SQLite files. |
| `MSWIKI_API_TOKEN` | Secret | No | Bootstrap admin bearer token for automation and tests. |
| `CONFIG_SIGNING_SECRET` | Secret | Prod | Optional HMAC-SHA256 secret for signing exported config digests. |
| `SESSION_SECRET` | Secret | Prod | Session signing secret. |
| `OAUTH_OIDC_NAME` | Runtime | No | Display label for generic OIDC provider (default: `OIDC / userdata.cloud`). |
| `OAUTH_OIDC_ISSUER` | Runtime | No | OIDC issuer URL (supports `.well-known/openid-configuration` discovery). |
| `OAUTH_OIDC_AUTH_URL` | Runtime | No | Optional explicit authorization endpoint overriding discovery. |
| `OAUTH_OIDC_TOKEN_URL` | Runtime | No | Optional explicit token endpoint overriding discovery. |
| `OAUTH_OIDC_USERINFO_URL` | Runtime | No | Optional explicit userinfo endpoint overriding discovery. |
| `OAUTH_OIDC_CLIENT_ID` | Runtime | No | OIDC client identifier. |
| `OAUTH_OIDC_CLIENT_SECRET` | Secret | No | OIDC client secret. |
| `OAUTH_OIDC_SCOPES` | Runtime | No | OAuth scopes (default: `openid profile email`). |
| `OAUTH_GITHUB_CLIENT_ID` | Runtime | No | GitHub OAuth app client ID. |
| `OAUTH_GITHUB_CLIENT_SECRET` | Secret | No | GitHub OAuth app client secret. |
| `OAUTH_GOOGLE_CLIENT_ID` | Runtime | No | Google OAuth client ID. |
| `OAUTH_GOOGLE_CLIENT_SECRET` | Secret | No | Google OAuth client secret. |
| `OAUTH_DEV_SIMULATION` | Runtime | No | Enables local simulated OIDC provider (`1` or `true`) for development/tests. |
| `ANTORA_DOCS_URL` | Runtime | No | Optional linked Antora documentation URL. |
| `DEFAULT_PEER_WIKI_URL` | Runtime | No | Suggested peer wiki URL in the federation form (e.g., `https://wiki.antora-supplemental.org`). |
| `ADMIN_WEBHOOK_URL` | Secret | No | Tier-0 zero-DNS webhook URL (ntfy.sh, Discord, Slack, or local `gent-mail` bridge). |
| `ADMIN_NOTIFY_EMAIL` | Runtime | No | Admin email address for federation alerts (Tier 1/2). |
| `FEDERATION_NOTIFY_RELAY_URL` | Runtime | No | Tier-1 zero-DNS hosted email relay endpoint. |
| `FEDERATION_NOTIFY_RELAY_TOKEN` | Secret | No | Bearer token for `FEDERATION_NOTIFY_RELAY_URL`. |
| `SMTP_URL` | Secret | No | Tier-1 personal SMTP-587 connection URI (no domain DNS required). |
| `MAIL_API_KEY` | Secret | No | Tier-2 official domain transactional email API key (Resend-compatible). |
| `MAIL_FROM` | Runtime | No | Tier-2 verified sender address (once SPF/DKIM/DMARC are configured). |
| `GEMINI_API_KEY` | Secret | CLI | Optional key used solely by `scripts/generate-helium-batch.mjs` for Batch API submission. |

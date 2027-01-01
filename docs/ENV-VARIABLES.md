# Environment Variables Registry

Names only. Never store secret values in Git, docs, or `.env.example`.

| Variable | Purpose | Required | If unset | Source |
| --- | --- | --- | --- | --- |
| `PORT` | HTTP listen port for the Node server. | No | Uses `4340`. | Local process env. |
| `MSWIKI_SITE_NAME` | Display title shown in the shell and federation descriptor. | No | Uses `MSWiki`. | Wrangler `vars` on the Worker; local `.env`. |
| `MSWIKI_PUBLIC_URL` | Canonical public origin for `/sitemap.xml`, JSON-LD, and federation callbacks. | No | Uses the request origin. Production Worker sets `https://mswiki.link`. | Wrangler `vars`; local `.env`. |
| `MSWIKI_DB_PATH` | Explicit SQLite database file path for local Node. | No | Uses `.local-data/mswiki.sqlite`. | Local `.env`. Production uses Durable Object SQLite. |
| `MSWIKI_DATA_DIR` | Local data directory for SQLite files. | No | Uses `.local-data`. | Local `.env`. |
| `MSWIKI_API_TOKEN` | Bootstrap admin bearer token for automation and tests. | Optional | Bearer admin auth is disabled. | Wrangler secret; local `.env`. |
| `CONFIG_SIGNING_SECRET` | HMAC-SHA256 secret for signing exported config digests. | Optional | Digest export stays unsigned. | Wrangler secret; local `.env`. |
| `SESSION_SECRET` | Session signing secret reserved for production hardening. | Optional | Current sessions use random DB tokens. | Wrangler secret; local `.env`. |
| `OAUTH_OIDC_NAME` | Display label for a generic OIDC provider. | Optional | Uses `OIDC / userdata.cloud`. | Local `.env` or Worker secret/var. |
| `OAUTH_OIDC_ISSUER` | OIDC issuer URL, including `.well-known` discovery. | Optional | Generic OIDC login is hidden. | Identity provider console. |
| `OAUTH_OIDC_AUTH_URL` | Explicit authorization endpoint overriding discovery. | Optional | Discovery supplies the URL. | Identity provider console. |
| `OAUTH_OIDC_TOKEN_URL` | Explicit token endpoint overriding discovery. | Optional | Discovery supplies the URL. | Identity provider console. |
| `OAUTH_OIDC_USERINFO_URL` | Explicit userinfo endpoint overriding discovery. | Optional | Discovery supplies the URL. | Identity provider console. |
| `OAUTH_OIDC_CLIENT_ID` | OIDC client identifier. | Optional | Generic OIDC login is hidden. | Identity provider console. |
| `OAUTH_OIDC_CLIENT_SECRET` | OIDC client secret. | Optional | Generic OIDC login is hidden. | Identity provider console; Wrangler secret. |
| `OAUTH_OIDC_SCOPES` | OAuth scopes for generic OIDC. | Optional | Uses `openid profile email`. | Local `.env` or Worker var. |
| `OAUTH_GITHUB_CLIENT_ID` | GitHub OAuth app client ID. | Optional | GitHub login is hidden. | GitHub OAuth app settings. |
| `OAUTH_GITHUB_CLIENT_SECRET` | GitHub OAuth app client secret. | Optional | GitHub login is hidden. | GitHub OAuth app settings; Wrangler secret. |
| `OAUTH_GOOGLE_CLIENT_ID` | Google OAuth client ID. | Optional | Google login is hidden. | Google Cloud console. |
| `OAUTH_GOOGLE_CLIENT_SECRET` | Google OAuth client secret. | Optional | Google login is hidden. | Google Cloud console; Wrangler secret. |
| `OAUTH_DEV_SIMULATION` | Enables the local simulated OIDC provider. | Optional | Simulation stays off. | Local `.env` (`1` or `true`). |
| `ANTORA_DOCS_URL` | Optional linked Antora documentation URL. | Optional | Docs link is omitted. | Local `.env` or Worker var. |
| `DEFAULT_PEER_WIKI_URL` | Suggested peer wiki URL in the federation form. | Optional | Form has no default peer. | Local `.env` or Worker var. |
| `ADMIN_WEBHOOK_URL` | Tier-0 webhook for federation alerts. | Optional | Inbox-only admin notices. | ntfy, Discord, Slack, or gent-mail; Wrangler secret. |
| `ADMIN_NOTIFY_EMAIL` | Admin email address for federation alerts. | Optional | Email notices stay off. | Operator mailbox. |
| `FEDERATION_NOTIFY_RELAY_URL` | Tier-1 hosted email relay endpoint. | Optional | Relay mail stays off. | Relay provider; Worker var. |
| `FEDERATION_NOTIFY_RELAY_TOKEN` | Bearer token for the email relay. | Optional | Relay calls omit auth. | Relay provider; Wrangler secret. |
| `SMTP_URL` | Tier-1 personal SMTP-587 connection URI. | Optional | SMTP mail stays off. | Mailbox provider; Wrangler secret. |
| `MAIL_API_KEY` | Tier-2 transactional email API key. | Optional | Domain mail stays off. | Mail API dashboard; Wrangler secret. |
| `MAIL_FROM` | Tier-2 verified sender address. | Optional | Domain mail stays off. | After SPF/DKIM/DMARC on `mswiki.link`. |
| `GEMINI_API_KEY` | Gemini Batch API key for `scripts/generate-helium-batch.mjs`. | Optional | Batch submission is skipped. | Google AI Studio; local env only. |

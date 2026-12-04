# GrowwLens

GrowwLens is a standalone prototype for turning recent Groww app reviews into a
product feedback signal. It is built with Next.js and is designed for Vercel.

## Experience brief

Recorded user request: replace the long inline home page with one or two
additional pages reachable from navigation, make text easier to read, reduce
information density, and let readers expand customer comments when they want
more detail. The app now separates **Overview**, **Reviews**, and **Pulse & fees**;
report state is shared while navigating, review excerpts expand on demand, and
the Reviews page downloads the original uploaded CSV unchanged. If demo mode is
active, **Download reviews** returns the bundled `reviews_sample.csv` directly.
Uploaded CSVs and their analysis are saved in browser storage so the source
remains available after reload; **Reset to demo** clears that saved upload.
The header uses the supplied updated purple GrowwLens logo.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The Overview starts with a
read-only snapshot of the supplied 12-week sample. Use **Upload review CSV** to
analyze another file; required columns are `review_date` and `review_text`.
Optional columns include `review_title`, `rating`, and `platform`. Use the
navigation tabs to open selected customer comments or the generated outputs.

To enable AI pulse generation locally, copy `.env.example` to `.env.local` and
set `GROQ_API_KEY`. The default model is `openai/gpt-oss-20b` served by Groq;
override it with `GROQ_MODEL` if needed. Never commit `.env.local`. Without a
key, the page still provides a local template preview. The user must check the
consent box before report aggregates and selected quote excerpts are sent to
Groq; the original CSV stays in the browser. The fee explainer is composed from
verified official source facts rather than model-invented rates.

Run the focused checks with:

```bash
npm test
npm run lint
npm run build
```

## Review intelligence and fee evidence

The demo report shows precomputed analysis for 5,500 reviews dated 2026-09-03
through 2026-11-24. The Reviews page bundles up to 500 recent, theme-matched
review rows selected proportionally across themes in `public/reviews_sample.csv`;
the complete source dataset is not bundled. Upload a CSV to explore its full
source. The initial fee signal is **sell-side charge visibility**. Its
keyword-based counts are review triage signals, not proof that every mention
concerns the same charge.

The fee explainer cites [Groww pricing](https://groww.in/pricing) and the
[Groww brokerage calculator](https://groww.in/calculators/brokerage-calculator).
Theme assignment is a deterministic first-match keyword pass, not semantic AI
clustering. Unmatched reviews are not forced into a theme.

## Protected Notion and Gmail workflow

The Outputs page offers **Open Gmail** to open a compose draft with the
recipient and subject prefilled; it copies the message body for the user to
paste, review, and send. **Open in email app** remains available as a plain-text
`mailto` fallback. A protected Gmail API send is also available when the
server-side OAuth and workflow settings are configured. The exact recipient,
subject, and body are shown again before the user checks the final send-approval
box. API sends happen only after that explicit confirmation. The MCP service
uses a stable message ID and checks Gmail Sent before a retry to reduce
duplicate sends; if verification fails, check Sent before retrying. Gmail API
messages are sent, not silently saved as drafts.

### Sign-in and security

The access code is entered once in a same-origin HTTPS sign-in request. The
server verifies it using a constant-time comparison, then issues an eight-hour
Secure, HttpOnly, SameSite cookie. The browser does not store the code or see
the MCP/API credentials; later requests authenticate with that cookie. Only a
hash of the session token is stored in PostgreSQL.

Persistent database rate limits allow five sign-in attempts per IP per 15
minutes, eight action requests per session per minute, and 30 status checks per
session per minute. Invalid cross-origin writes are rejected. The MCP service
has a separate bearer token; Notion/Gmail credentials stay in its environment.

### Setup, one step at a time

1. **Create a private PostgreSQL database** (for example, on Neon or Supabase).
   Use its TLS connection URL as `WORKFLOW_DATABASE_URL` on Vercel and
   `MCP_DATABASE_URL` on the MCP host. The app and service create their tables.
2. **Set up Notion.** Create an internal integration, put its secret in
   `NOTION_API_KEY`, create a page titled exactly
   `GrowwLens — Weekly Product Pulse Log`, share the page with the integration,
   and put the page ID in `NOTION_PAGE_ID`. It needs permission to read and
   insert blocks.
3. **Set up Google OAuth.** Enable the Gmail API in a Google Cloud project and
   authorize the Gmail account that should send the email with `gmail.send` and
   `gmail.readonly` permissions. Read-only access is used only to check whether
   a previous send already reached Gmail Sent during retry recovery. Add the
   OAuth client ID, client secret, and refresh token to the MCP host as
   `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REFRESH_TOKEN`.
4. **Deploy the MCP service separately.** `mcp-server/` is a genuine
   Streamable HTTP MCP server and requires Node.js 22+. For exact Railway
   root-directory, build/start command, port, health-check, and environment
   variable instructions, see [`mcp-server/README.md`](./mcp-server/README.md).
   Configure the database, Notion, and Google variables above and a random
   `MCP_SERVER_TOKEN` of at least 32 characters. Use the resulting
   `https://YOUR-MCP-HOST/mcp` URL; `/health` checks service/database health.
5. **Configure Vercel** with server-only variables:
   - `GROWWLENS_WORKFLOW_ACCESS_CODE`: private code users enter to unlock actions.
   - `WORKFLOW_SESSION_SECRET`: random value of at least 32 characters for
     protecting rate-limit identifiers.
   - `WORKFLOW_DATABASE_URL`: PostgreSQL URL from step 1.
   - `MCP_SERVER_URL`: MCP endpoint including `/mcp`.
   - `MCP_SERVER_TOKEN`: same secret configured on the MCP host.
   Keep `GROQ_API_KEY` and `GROQ_MODEL` for AI Product Pulse generation.
   Redeploy when environment variables change.
6. **Test the workflow.** Generate the pulse and fee explanation, open the email
   preview, enter a recipient, sign in with the GrowwLens send access code, and
   review the exact-message confirmation. Confirm the send and check Gmail Sent.
   The email must not send before the final confirmation. Retry only after
   checking Sent if the outcome is uncertain.

Do not paste tokens, access codes, database URLs, or OAuth credentials into
chat, source files, or browser storage. Put secrets in ignored `.env.local` for
local development or in the deployment host's secret environment settings.
Example values in `.env.example` and `mcp-server/.env.example` are blank.

Run the app checks with:

```bash
npm test
npm run lint
npm run build
```

Run the MCP service checks with:

```bash
npm test --prefix mcp-server
npm run build --prefix mcp-server
```

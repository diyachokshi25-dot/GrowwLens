# GrowwLens

GrowwLens is a standalone prototype for turning recent Groww app reviews into a
product feedback signal. It is built with Next.js and is designed for Vercel.

## Experience brief

Recorded user request: replace the long inline home page with one or two
additional pages reachable from navigation, make text easier to read, reduce
information density, and let readers expand customer comments when they want
more detail. The app now separates **Overview**, **Reviews**, and **Pulse & fees**;
report state is shared while navigating, review excerpts expand on demand, and
the Reviews page downloads the original uploaded CSV unchanged. The demo has
only selected excerpts, so its download stays disabled until the full source
CSV is uploaded. Uploaded CSVs and their analysis are saved in browser storage
so the source remains available after reload; **Reset to demo** clears that
saved upload. The header uses the supplied lens-and-lemon GrowwLens logo on a
subtle white/pastel-green strip.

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

## Step 1: review intelligence

The demo report shows precomputed analysis for 5,500 reviews dated 2026-09-03
through 2026-11-24. The repository includes four selected excerpts in
`data/reviews_sample.csv`, not the complete source dataset. The prototype shows
five keyword-based clusters, the top three clusters, verbatim review excerpts,
and fee-clarity candidates. Uploaded reviews are analyzed locally in the
browser; this step does not send review text to an AI provider or connect to
internal tools.

The initial fee signal is about **sell-side charge visibility**. Of 154 reviews
matching the fee/charge theme, 12 also match charge-clarity wording and 4 of
those mention selling or an order. This is a review-triage signal, not proof
that every mention concerns the same charge. The report displays the matching
review excerpt so a product or support owner can verify the interpretation.

The current top three clusters are investment products/portfolio (232 reviews),
trading/order execution (178), and customer support/account operations (160).
Another 4,632 reviews did not match the five specific theme vocabularies and
are kept out of the cluster counts rather than forced into a theme.

The fee explainer cites [Groww pricing](https://groww.in/pricing) and the
[Groww brokerage calculator](https://groww.in/calculators/brokerage-calculator).
It distinguishes DP charges from brokerage, notes that other costs may apply,
and directs customers to the contract note for exact charges.

Theme assignment is a deterministic first-match keyword pass, not semantic AI
clustering. Unmatched reviews are excluded from the five theme counts and shown
separately. Fee candidates require both a fee term and a clarity cue; the
sell/order subset is narrower still.

## Current scope

Steps 1–3 are implemented: review intelligence, an opt-in Groq pulse endpoint,
a local preview, a source-grounded fee explanation, and a formatted email
preview assembled from the current pulse and fee issue. In the email dialog,
enter a recipient, preview or edit the subject and message, then open it in
your configured email app. This uses `mailto`: GrowwLens does not send the
message directly, and the email app receives a plain-text body; review and send
it there. The AI endpoint has a best-effort in-memory limit of five requests
per minute per IP; protect the deployment with access controls before setting
a production API key. Document integration, GitHub publishing, and Vercel
deployment remain future work.

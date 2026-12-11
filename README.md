# Rahat Queue

Turns raw disaster messages (Hindi, romanized or script Bengali, English, mixed) into a ranked,
explainable queue that a control-room operator verifies.

> **Decision-support prototype. Not a real emergency service.** In an emergency in India, call 112.
> All sample messages are fictional. Do not enter real personal data.

**Live demo:** _add your Vercel URL here_

## Features

| Requirement | How |
|---|---|
| Schema-validated extraction with Gemini | JSON Schema in the request, validated again on the server |
| Priority queue with reasons | Critical / High / Medium / Low, each card quotes the words that caused it |
| Human verification | Confirm / Edit / Reject, with the reasons for doubt listed |
| Duplicate merging | Only with specific, matching location evidence; reversible |
| Suggested teams | From a limited demo inventory; nothing is dispatched |
| API failure | Second model, then offline keyword rules (server or browser) |
| Bonus | Simulate Night, Trust panel, English/Hindi/Bengali UI, voice input, map |

## Architecture

```mermaid
flowchart LR
  A[Operator: text or voice] -->|PII masked in browser| B["/api/triage"]
  B --> C[Extractor: Gemini]
  C --> D[Schema validation + evidence check]
  D --> E[AI Auditor: may only add warnings]
  B -. API fails .-> R[Offline rules]
  E --> F[Prioritizer]
  R --> F
  F --> G[Deduper] --> H[Planner] --> I[Auditor] --> J[Ranked queue] --> K[Operator confirms]
```

* The server (`api/`, `lib/`) holds the API key and is stateless.
* `public/shared/` is plain JavaScript used by both server and browser. The queue is a pure
  function of *records + operator decisions*, so it is easy to test.
* The Prioritizer, Deduper, Planner and final Auditor are code, not prompts, on purpose: they are
  repeatable, explainable, cannot hallucinate and cost no API calls.
* No framework and no npm dependencies. Leaflet is copied into `public/vendor`.

## Prompts

| File | Role |
|---|---|
| `prompts/extractor.v1.js` | Extracts facts; must quote evidence; treats messages as data |
| `prompts/auditor.v1.js` | Second opinion; can flag or raise to High, never lower |

Code agents are versioned the same way (`*.v1.js`). To change behaviour, add a `v2` file and
switch the import, so results stay comparable.

## Safety design

* **No invented facts:** location, counts, signals and resources are discarded unless their quoted
  words appear in the message. Removed values are shown on the card.
* **Never under-triage on the AI's word:** the AI can raise a rule-based priority, not lower it.
* **Prompt injection:** messages are sent as JSON data, suspected injections go in a separate
  request, they get no say in priority, and they are flagged. The model has no tools or actions.
* **XSS:** the UI only creates text nodes; a strict Content-Security-Policy is set.
* **PII:** phone, email, Aadhaar, PAN and self-introduced names are masked before leaving the
  browser. Originals stay in memory only and are gone on reload.
* **Keys:** only in server environment variables; a test scans the repo.
* **Map:** only confirmed reports; coordinates come from a town list or the operator's pin.

## Run locally

Needs Node 22+.

```bash
cp .env.example .env    # add your Gemini API key
npm start               # http://localhost:3000
npm test
npm run eval            # accuracy on public/data/testset.json
```

## Deploy on Vercel

1. Import this repository at vercel.com (framework preset: Other).
2. Add the environment variable `GEMINI_API_KEY`.
3. Deploy, then open `/api/health`: `aiConfigured` should be `true`.

## Evaluation

The Trust panel measures the running system on 30 hand-labelled fictional messages. The test set
is small and was written alongside the offline rules, so offline scores are optimistic and say
little about unseen messages. Add your own before trusting any number.

## Known limits

* Personal names that are not introduced ("my name is…") are not masked. Free-tier Gemini data may
  be used by Google to improve its products.
* Duplicates written in different scripts or spellings may stay separate (the safe direction).
* The queue lives in one browser; there is no login or shared database.
* The per-IP rate limit is best effort on serverless hosting.
* Offline rules miss a lot. Every card they produce asks for verification.
* Voice input uses the browser's speech service (Chrome sends audio to Google).
* Hindi and Bengali interface text needs review by native speakers.

## Tools used

Google Gemini API, Node.js, vanilla JavaScript, Leaflet, OpenStreetMap tiles, GeoNames place data
(CC BY 4.0), Vercel, and Claude (AI assistant) for drafting the code.

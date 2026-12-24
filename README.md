# T4 verifier

A small web app that compares an applicant's name, employer and income against an uploaded T4.
A multimodal model reads the document. Plain, tested code decides pass, needs review or fail.
Advisors stay in the loop: the tool never declines an applicant.

## Run it

```bash
npm install
cp .env.example .env      # add ANTHROPIC_API_KEY, or leave it empty for demo mode
npm start                 # http://localhost:3000
npm test
```

Demo mode (no API key) returns a simulated T4 for Marie-Anne Tremblay, Groupe Alpha Ltée, $84,250,
so you can try the matching rules without a model.

## How it works

| Part | File | Role |
|---|---|---|
| Form and results screen | `public/` | Collects the three fields and the file, shows each check |
| API | `server.js` | `POST /api/verify`, file-type check by content, rate limit, security headers |
| Extraction | `src/extract.js` | Sends the file to the model, forces structured output, validates it |
| Matching rules | `src/match.js` | Normalization, thresholds, reason codes, confidence handling |
| Tests | `test/` | Rules and an end-to-end API test in demo mode |

Outcomes per check: **pass**, **needs review**, **fail**. Low extraction confidence always gives needs review.
Thresholds (income tolerance, name edit distance, minimum confidence) are in `CONFIG` at the top of `src/match.js`.

## Deploy

```bash
docker build -t t4-verifier .
docker run -p 3000:3000 -e ANTHROPIC_API_KEY=... t4-verifier
```

Any host that runs a Node 20+ app or a container works (Render, Railway, Fly.io, Cloud Run, ECS).
Set `ANTHROPIC_API_KEY` as a secret in the host, never in the repo.

## Before real applicant data

- Documents are processed in memory and never written to disk or logged. Keep it that way.
- Pick a hosting region and model vendor terms that meet your residency needs (PIPEDA, Law 25, bank partners).
- Add authentication and HTTPS in front of the app. Add CAPTCHA or stricter rate limits if it is public.
- This checks consistency, not authenticity. It cannot detect a forged T4.

## Not built yet

- French translation of the interface
- Advisor view, overrides and an audit log
- A second extraction pass or OCR cross-check on Box 14
- Handling several T4s per applicant
- Per-tenant configuration and branding for white-label use
- An evaluation set of labeled T4s to measure extraction accuracy before launch

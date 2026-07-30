# Candidate Matching Dashboard

Paste a partner's **job description** → get every **member scoring 60+** from the
Wonsulting Job Search Program (threshold adjustable), each with:

- a **0–100 fit score** + tier (Strong / Good / Possible / Weak)
- a **2–3 sentence "why they're a great fit"** grounded in real overlap
- their **past positions + companies**
- **LinkedIn, Resume (direct link to the doc), and Email** for easy outreach
- whether a full resume is on file

It's a small local web app: a Node server + a single-page dashboard. Candidate
data stays on your machine (it's PII), and Claude does the scoring.

---

## How it works

```
Paste JD ──▶ 1. Claude parses the JD into structured requirements (skills, titles, seniority…)
             2. Fast keyword pass ranks EVERY eligible member, forwards the closest ~25
             3. Claude reads each shortlisted member (structured profile + full resume
                when available) and scores them against the JD
             4. Dashboard shows EVERYONE scoring 60+ (adjustable), sorted by score
```

Only members whose **`*first_purchase_date`** is within the **last 12 months**
are eligible (see the note below on why not Column H). Locked/unshared resumes are skipped — those members are
still matched on their structured profile (target roles, top skills, background
summary), and the card is flagged `profile only`.

---

## Quick start

```bash
cd candidate-matching-dashboard
npm install
cp .env.example .env          # then paste your Claude API key into .env
npm start                     # ▶ http://localhost:3000
```

Get a Claude API key at <https://console.anthropic.com/> → **API Keys**.

The app ships with a small **seed index** (`data/candidates.json`) of real
members so you can try it immediately. Two of them have full resume text; the
rest match on their structured profile. To load the whole program, rebuild the
index below.

---

## Deploy for your whole team (Render)

Hosts the dashboard at a private URL your team reaches with a shared password.
Candidate data stays behind the login; your Claude API key lives only on the
server (teammates never see or need it — all searches bill to that one key).

**One-time setup (~10 min):**

1. Keep the GitHub repo **private** (it holds candidate data). It already is.
2. Push the branch, or merge it into the branch Render will deploy.
3. Go to <https://render.com> → sign up (you can log in with GitHub).
4. **New +** → **Blueprint** → connect this repo. Render reads `render.yaml`
   and creates the service automatically.
5. It will ask you to fill in two secrets:
   - `ANTHROPIC_API_KEY` → your Claude API key
   - `APP_PASSWORD` → any team password you choose
6. Click **Apply / Deploy**. In ~2 minutes you get a URL like
   `https://candidate-matcher.onrender.com`.
7. Share the **URL + password** with your team. Done.

**Updating the member list after launch:** rebuild the index locally
(`npm run ingest -- --csv data/raw.csv`), then `git add`, `git commit`, and
`git push`. Render redeploys automatically. (Because the rebuilt
`data/candidates.json` contains member data, keep the repo private.)

**Changing the password / key:** edit the value in the Render dashboard
(Environment tab) and save — it redeploys. Changing `APP_PASSWORD` logs everyone
out.

> Note: the Render **Starter** plan (~$7/mo) keeps the app always-on. The free
> plan works but "sleeps" when idle, so the first visit after a quiet spell takes
> ~30s to wake up.

## Building the full index

The candidate index is built from a CSV export of the **"All Time Resumes"**
sheet.

### Structured only (no Google setup — recommended first)

1. In the Google Sheet: **File → Download → Comma-separated values (.csv)**
2. Save it as `candidate-matching-dashboard/data/raw.csv`
3. Build the index:

   ```bash
   npm run ingest -- --csv data/raw.csv
   ```

This filters to the last 12 months (Column H), extracts each member's structured
profile, and writes `data/candidates.json`. Matching works great on this alone —
the background summary, target roles, and top skills are rich signal.

### Add full resume text (optional, richer matching)

Resume documents live in Google Drive, so this step needs Google access:

1. In [Google Cloud Console](https://console.cloud.google.com/): create an OAuth
   **Desktop app** client with the **Google Drive API** enabled, download it as
   `credentials.json` into this folder.
2. Generate a `token.json` once (any standard `googleapis` OAuth quickstart
   works) with the scope `https://www.googleapis.com/auth/drive.readonly`, using
   the same Google account that can open the sheet's resume links.
3. Re-run ingest with resumes:

   ```bash
   npm install googleapis
   npm run ingest -- --csv data/raw.csv --resumes
   ```

Open (shared) Google-Doc resumes are exported to text and cached in
`data/resume-cache/`; locked ones are skipped automatically. Re-running only
fetches new/uncached resumes.

> `credentials.json`, `token.json`, `data/raw*.csv`, and `data/resume-cache/`
> are git-ignored — they hold credentials or candidate PII.

---

## The date column

Eligibility is "last 12 months." The original instruction was **Column H**, but
in the export **Column H ("Date Created") is identical across every row** — it's
the date the sheet was exported, not when each member joined, so filtering on it
would pass *everyone*. We therefore default to **`*first_purchase_date`** (when
the member joined the program), which is a real per-person date.

To use a different column, override it and re-ingest:

```bash
DATE_COLUMN='Date Created' npm run ingest -- --csv data/raw.csv        # original Column H
DATE_COLUMN='*Last Engaged Date' npm run ingest -- --csv data/raw.csv  # recency-based
```

Members with a blank value in the chosen column are excluded; the ingest output
reports how many were skipped so you can sanity-check the count.

---

## Configuration

All optional, via `.env` (see `.env.example`):

| Variable | Default | Meaning |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | — | **Required.** Your Claude API key. |
| `APP_PASSWORD` | — (open) | Set to require a shared password before anyone can use the app. Leave blank for local use. |
| `MATCH_MODEL` | `claude-sonnet-5` | Model that deep-scores each shortlisted member. |
| `PARSE_MODEL` | `claude-haiku-4-5-20251001` | Model that parses the JD once per search. |
| `MIN_SCORE` | `60` | Only show members scoring at/above this (0–100). All qualifying members are shown. |
| `SHORTLIST_SIZE` | `25` | How many closest members Claude deep-scores per search (the pool the 60+ filter draws from). |
| `RESULTS_SIZE` | `50` | Safety cap on cards rendered (rarely hit). |
| `DATE_WINDOW_MONTHS` | `12` | Eligibility window. |
| `DATE_COLUMN` | `*first_purchase_date` | Sheet column used for the eligibility window. |
| `REQUIRE_OPEN_RESUME` | `false` | If `true`, only members with an accessible resume are indexed. |
| `PORT` | `3000` | Dashboard port. |

## Cost & privacy

- Each search makes **1 small JD-parse call + one deep-score call per shortlisted
  member** (default 12). With Sonnet that's roughly a few cents per search.
- Candidate data never leaves your machine except the shortlisted profiles/résumés
  sent to the Claude API for scoring. Don't deploy this publicly without adding
  auth — it exposes member PII.

## Project layout

```
candidate-matching-dashboard/
├── server.mjs            Express server + /api/match, /api/health
├── src/
│   ├── config.mjs        All tunables (env-overridable)
│   ├── anthropic.mjs     Claude client (forced-JSON tool calls)
│   ├── match.mjs         Parse JD → keyword pre-rank → deep score
│   └── ingest.mjs        CSV → filtered, structured index (+ optional resumes)
├── public/               The dashboard (index.html, app.js, style.css)
└── data/candidates.json  The candidate index (seeded; rebuild with ingest)
```

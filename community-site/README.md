# Wonsulting Community

A Slack-style community web app for Wonsulting's **B2B Job-Placement Initiative** — a direct
bridge between active Job Search Program clients and companies that are hiring. Members join by
emailed invite link, and three channels put real opportunities in front of them every week.

This is a runnable **MVP prototype**: a real Next.js app backed by a local SQLite database with
seed data, so you can click through the whole experience and iterate before wiring up production
hosting and email delivery.

## What's inside

- **Three channels** (from the initiative one-pager):
  - 🔥 **Active Job Postings — Hiring Now** — roles from recruiters/founders in our network.
    **Reacting = consent**: a reaction tells us to pull the member's resume and share it with the
    recruiter for that role. Admins see the list of who consented, per role.
  - 🗓️ **Active Weekly Job Postings** — curated live roles with an "Apply directly" link.
  - 📚 **Other Resources** — guides, trainings and tools from the Wonsulting team.
- **Invite by email (admin panel)** — admins add an email and get a unique invite link to paste
  into an announcement email. No email service required to start.
- **Magic-link sign-in** — passwordless. Members request a link with their email. In the MVP the
  link is shown on-screen; swapping in an email service later only changes how it's delivered.
- **Community join rules enforced** — real first name, last name, email and a profile photo are
  required to join. Admins can remove accounts that don't meet the bar and reinstate them.
- **Soft-launch posting limits** — only admins and moderators can post roles/resources; members
  react. Promote trusted VAs to **Moderator** from the admin panel.

## Quick start

```bash
cd community-site
npm install          # also generates the Prisma client (postinstall)
npm run dev          # http://localhost:3000
```

The repo ships with a seeded `dev.db`, so it runs immediately. To sign in as the admin:

1. Go to **/login**, enter `jonathan@wonsulting.com`, and click **Send magic link**.
2. Click **Open magic link** — you're in as an admin.

To reset the database back to fresh seed data at any time:

```bash
npm run db:reset
```

The seed creates the three channels, an admin (Jonathan Javier), a few sample members, and example
posts/reactions.

## Hiring Now ← Google Sheet automation

Roles flow into the **Active Job Postings — Hiring Now** channel straight from a
Google Sheet. Any row where **Column J ("Positive response?")** is **Yes** (and a
role is filled in) becomes a post. Sheet columns map like this:

| Sheet column | Used for |
| --- | --- |
| E Company, F Role, G Location | the post's company / title / location |
| H Job Links (or D Post link) | the "Apply directly" link |
| L Job Description | the post body |
| A Name, B Email, C Profile | recruiter contact — **admins & moderators only** |
| **J Positive response?** | the gate: import when this is **Yes** |

- **Sync now:** admins click *Sync now* in **Manage community** to pull the sheet.
- **Auto every few minutes:** point any scheduler at
  `GET /api/sync?secret=YOUR_SECRET` (set `SYNC_SECRET`). Good options: Vercel
  Cron, [cron-job.org](https://cron-job.org), or a Google Apps Script time trigger.
- **Job filled:** when a row later leaves "Yes" (or is deleted), the post is
  **kept** and flagged **"Job is filled! 🎉"**, and stops taking new reactions —
  so member interest/consent history isn't lost.

**Sheet must be readable by the app.** In Google Sheets: **Share → General access
→ Anyone with the link → Viewer**, or **File → Share → Publish to web**. Set
`SHEET_ID`/`SHEET_GID` (or the full `SHEET_CSV_URL`) in your environment.

**Optional — instant on-edit sync (Google Apps Script).** For true real-time,
add this to the sheet (Extensions → Apps Script) and set an installable
`onChange` or time-driven trigger:

```js
function syncCommunity() {
  UrlFetchApp.fetch("https://YOUR_APP_URL/api/sync?secret=YOUR_SECRET", { muteHttpExceptions: true });
}
```

## "Start here" onboarding & master resumes

New members land on a **Start here** page before entering the community. It:

- explains what each channel is for,
- shows the disclaimer that *interest is not a guaranteed interview — the
  recruiter reaches out directly if they want to move forward*, and
- collects the member's **master resume** (PDF/Word).

When a member reacts in Hiring Now (react = consent), that master resume becomes
downloadable to **admins and moderators** in the consent list under each role, so
your team can forward it to the recruiter. Members can revisit **Start here** any
time to update their resume.

## Changing the brand colors

All theming flows from a single block of tokens at the top of
[`src/app/globals.css`](src/app/globals.css) — the deep **navy blue** and **light green** scales.
Replace those hex values and every sidebar, button, badge and accent updates automatically. (These
are a faithful navy + light-green palette; drop in the exact Wonsulting hex codes there when you
have them.)

## How it's built

| Area        | Choice                                                        |
| ----------- | ------------------------------------------------------------- |
| Framework   | Next.js 16 (App Router, Server Components, Server Actions)    |
| Styling     | Tailwind CSS v4 (CSS-first theme in `globals.css`)            |
| Database    | SQLite via Prisma 7 (`@prisma/adapter-better-sqlite3`)        |
| Auth        | Opaque server-side sessions in an httpOnly cookie             |
| Uploads     | Profile photos saved to `public/uploads/`                     |

Key files:

- `prisma/schema.prisma` — data model (User, Invite, Session, Channel, Post, Reaction).
- `src/lib/auth.ts` — sessions, magic links, join-rule checks.
- `src/app/(app)/` — the signed-in app shell, channels, and admin panel.
- `src/app/invite/[token]/` — the join flow (profile + photo, then auto sign-in).

## Moving toward production (next steps)

When you're ready to go beyond the local prototype:

1. **Email delivery** — send invite + magic-link emails automatically via a provider (e.g. Resend
   or SendGrid). The link-generation logic already exists in `src/lib/auth.ts`; only delivery
   changes.
2. **Hosted database** — swap the SQLite adapter for Postgres (`@prisma/adapter-pg`) and point
   `DATABASE_URL` at a managed database.
3. **File storage** — move profile-photo uploads from the local disk to object storage (e.g. S3).
4. **Deploy** — host on Vercel (or similar) and set `APP_BASE_URL` so generated links use your real
   domain.

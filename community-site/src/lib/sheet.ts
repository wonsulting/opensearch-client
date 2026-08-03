import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";

// The Google Sheet that feeds the "Hiring Now" channel. Override the whole CSV
// URL with SHEET_CSV_URL, or just the id/gid, via env.
const SHEET_ID = process.env.SHEET_ID ?? "1Voi6G2V6eEFwLwD5WGenNoGnBwf7AS_omNGnuYUUtPY";
const SHEET_GID = process.env.SHEET_GID ?? "0";

export function sheetCsvUrl(): string {
  return (
    process.env.SHEET_CSV_URL ??
    `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=${SHEET_GID}`
  );
}

// Column layout (0-based) of the sheet.
const COL = {
  name: 0, // A  recruiter / hiring manager / founder
  email: 1, // B
  profile: 2, // C
  postLink: 3, // D
  company: 4, // E
  role: 5, // F
  location: 6, // G
  jobLink: 7, // H
  reachedOut: 8, // I
  positive: 9, // J  <-- gate: import when this is "Yes"
  note: 10, // K
  description: 11, // L
};

export type SyncResult = {
  ok: boolean;
  error?: string;
  totalRows: number;
  eligible: number; // rows with Positive response = Yes and a role
  created: number;
  updated: number;
  filled: number; // posts marked "Job is filled!" because they left the sheet
  skipped: number;
};

/** RFC 4180 CSV parser — handles quoted fields with commas and newlines. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (c === "\r") {
      // ignore; handled by the \n branch
    } else {
      field += c;
    }
  }
  // trailing field / row
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function cell(row: string[], idx: number): string {
  return (row[idx] ?? "").trim();
}

function keyFor(company: string, role: string, link: string): string {
  return createHash("sha1").update(`${company}||${role}||${link}`.toLowerCase()).digest("hex");
}

/**
 * Pull the sheet and reconcile the Hiring Now channel:
 *  - rows where Column J = "Yes" (and a role is present) become/refresh posts
 *  - sheet-sourced posts that are no longer "Yes" are marked FILLED (kept)
 */
export async function syncHiringNowFromSheet(authorId: string): Promise<SyncResult> {
  const empty: SyncResult = {
    ok: false,
    totalRows: 0,
    eligible: 0,
    created: 0,
    updated: 0,
    filled: 0,
    skipped: 0,
  };

  const channel = await prisma.channel.findUnique({ where: { key: "hiring-now" } });
  if (!channel) return { ...empty, error: "Hiring Now channel not found." };

  let text: string;
  try {
    const res = await fetch(sheetCsvUrl(), { redirect: "follow", cache: "no-store" });
    if (!res.ok) {
      return {
        ...empty,
        error: `Couldn't read the sheet (HTTP ${res.status}). In Google Sheets, set Share → "Anyone with the link: Viewer", or File → Share → Publish to web.`,
      };
    }
    text = await res.text();
    if (text.trimStart().startsWith("<")) {
      return {
        ...empty,
        error:
          'The sheet returned a sign-in page instead of data. Set Share → "Anyone with the link: Viewer" (or Publish to web).',
      };
    }
  } catch (e) {
    return { ...empty, error: e instanceof Error ? e.message : "Network error reading the sheet." };
  }

  const rows = parseCsv(text);
  if (rows.length <= 1) return { ...empty, ok: true, totalRows: 0 };

  // Skip the header row.
  const dataRows = rows.slice(1);

  // Existing sheet-sourced posts in this channel, keyed by externalKey.
  const existing = await prisma.post.findMany({
    where: { channelId: channel.id, source: "sheet" },
    select: { id: true, externalKey: true, status: true },
  });
  const existingByKey = new Map(existing.map((p) => [p.externalKey ?? "", p]));

  const seen = new Set<string>();
  let created = 0;
  let updated = 0;
  let eligible = 0;
  let skipped = 0;

  for (const row of dataRows) {
    const positive = cell(row, COL.positive).toLowerCase();
    const role = cell(row, COL.role);
    if (positive !== "yes" || !role) {
      skipped++;
      continue;
    }
    eligible++;

    const company = cell(row, COL.company);
    const location = cell(row, COL.location);
    const jobLink = cell(row, COL.jobLink);
    const postLink = cell(row, COL.postLink);
    const profile = cell(row, COL.profile);
    const applyUrl = jobLink || postLink || null;
    const key = keyFor(company, role, jobLink || postLink || profile);
    if (seen.has(key)) continue; // duplicate row in the sheet
    seen.add(key);

    const data = {
      title: role,
      company: company || null,
      location: location || null,
      body: cell(row, COL.description),
      applyUrl,
      recruiterName: cell(row, COL.name) || null,
      recruiterContact: cell(row, COL.email) || profile || null,
      status: "OPEN" as const,
    };

    const found = existingByKey.get(key);
    if (found) {
      await prisma.post.update({ where: { id: found.id }, data });
      updated++;
    } else {
      await prisma.post.create({
        data: { ...data, channelId: channel.id, authorId, source: "sheet", externalKey: key },
      });
      created++;
    }
  }

  // Anything previously imported that is no longer "Yes" → mark as filled (keep).
  let filled = 0;
  for (const p of existing) {
    if (p.externalKey && !seen.has(p.externalKey) && p.status !== "FILLED") {
      await prisma.post.update({ where: { id: p.id }, data: { status: "FILLED" } });
      filled++;
    }
  }

  return { ok: true, totalRows: dataRows.length, eligible, created, updated, filled, skipped };
}

/** Pick an author for scheduled/unattended syncs (first admin). */
export async function defaultSyncAuthorId(): Promise<string | null> {
  const admin = await prisma.user.findFirst({
    where: { role: "ADMIN", status: "ACTIVE" },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return admin?.id ?? null;
}

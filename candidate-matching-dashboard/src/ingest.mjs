// Build data/candidates.json from a CSV export of the "All Time Resumes" sheet.
//
// Easy path (no Google setup, structured matching only):
//   1. In the Google Sheet: File -> Download -> Comma-separated values (.csv)
//   2. Save it as candidate-matching-dashboard/data/raw.csv
//   3. npm run ingest -- --csv data/raw.csv
//
// Full path (also pulls resume text for open/shared docs):
//   Add Google OAuth (see README "Refreshing the index"), then:
//   npm run ingest -- --csv data/raw.csv --resumes
//
// Locked resumes are skipped automatically; those members are still included
// and matched on their structured profile unless REQUIRE_OPEN_RESUME=true.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'csv-parse/sync';
import { config } from './config.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

// ---- args ----------------------------------------------------------------
const args = process.argv.slice(2);
const getArg = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : def;
};
const csvPath = getArg('csv', 'data/raw.csv');
const withResumes = args.includes('--resumes');

// Header -> our field. First matching header that exists in the sheet wins.
const FIELD_MAP = {
  firstName: ['First Name'],
  lastName: ['Last Name'],
  email: ['*Email', 'Email'],
  linkedin: ['*Your LinkedIn URL', '*LinkedIn URL', '*What is your Updated LinkedIn Profile?'],
  dateCreated: [config.dateColumn], // "*first_purchase_date" by default (see config.mjs)
  revisedResumeDoc: ['*Revised Resume Doc'],
  resumeLink: [
    '*Please provide the Google Drive link to your finalized resume received from your coach.',
    '*Google Drive Resume Link (Make Sure It\'s Shared)',
    '*Resume Link',
    '*typeform resume link',
  ],
  currentCompany: ['*Which company do you presently work for?', '*Company', 'Organization'],
  currentTitle: ['*Job Title', 'Job Title', '*Position Title'],
  field: ['*What field are you in?', '*What field are you interested in?'],
  careerStage: ['*Where are you in your career?', '*Typeform where are you in your career?'],
  seniority: ['*What seniority level should we target?'],
  targetRolesRaw: [
    '*What\'s your target role and industry? (Minimum 3 Roles)',
    '*What\'s your target role? (at least 3 titles required)*',
    '*3 Alternate Titles  You\'d Want To Apply For',
  ],
  topSkillsRaw: ['*What are your top 3 skills?'],
  backgroundOverview: [
    '*Please give us a brief overview of your professional background and what you\'re looking to accomplish next!',
  ],
  highlights: [
    '*What would you like to highlight about yourself in your resume?',
    '*What do you want to highlight in your resume?',
  ],
  location: [
    '*Which Country & Locations are you looking to apply to?',
    '*If you are open to in-person or hybrid roles, what cities are you willing to commute to?',
    '*Please provide your home address',
  ],
  visa: [
    '*Will you now or in the future require sponsorship for employment visa status? ',
    '*Will you now or in future require visa sponsorship?',
    '*Do you now or will you in the future require visa sponsorship?',
  ],
  tags: ['Tags'],
};

const pick = (row, headers) => {
  for (const h of headers) {
    if (h in row && String(row[h]).trim()) return String(row[h]).trim();
  }
  return '';
};

const splitList = (s) =>
  s
    ? s
        .split(/[,;\n]|\s\d[.)]\s|\s-\s/)
        .map((x) => x.trim())
        .filter((x) => x.length > 1 && x.length < 80)
        .slice(0, 8)
    : [];

// Pull a Google file id from any Docs/Drive URL.
export function fileIdFromUrl(url) {
  if (!url) return null;
  const m =
    url.match(/\/document\/d\/([a-zA-Z0-9_-]+)/) ||
    url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) ||
    url.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/) ||
    url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  return m ? m[1] : null;
}

function withinWindow(dateStr) {
  if (!dateStr) return false;
  const d = new Date(dateStr.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return false;
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - config.dateWindowMonths);
  return d >= cutoff;
}

async function main() {
  const abs = path.resolve(ROOT, csvPath);
  if (!fs.existsSync(abs)) {
    console.error(`CSV not found: ${abs}\nExport the sheet as CSV first (see the header of this file).`);
    process.exit(1);
  }
  const rows = parse(fs.readFileSync(abs, 'utf8'), { columns: true, skip_empty_lines: true, relax_column_count: true });
  console.log(`Read ${rows.length} rows from ${csvPath}`);

  let resumeFetcher = null;
  if (withResumes) {
    resumeFetcher = await loadResumeFetcher(); // lazy — only needs googleapis if used
  }

  const out = [];
  let skippedDate = 0;
  let lockedResumes = 0;
  const resumeCacheDir = path.resolve(ROOT, 'data/resume-cache');
  if (withResumes) fs.mkdirSync(resumeCacheDir, { recursive: true });

  for (const row of rows) {
    const dateCreated = pick(row, FIELD_MAP.dateCreated);
    if (!withinWindow(dateCreated)) {
      skippedDate++;
      continue;
    }

    const first = pick(row, FIELD_MAP.firstName);
    const last = pick(row, FIELD_MAP.lastName);
    const name = [first, last].filter(Boolean).join(' ').trim();
    if (!name) continue;

    const resumeDoc = pick(row, FIELD_MAP.revisedResumeDoc) || pick(row, FIELD_MAP.resumeLink);
    const candidate = {
      id: pick(row, ['ID']) || name,
      name,
      email: pick(row, FIELD_MAP.email),
      linkedin: pick(row, FIELD_MAP.linkedin),
      dateCreated,
      currentCompany: pick(row, FIELD_MAP.currentCompany),
      currentTitle: pick(row, FIELD_MAP.currentTitle),
      field: pick(row, FIELD_MAP.field),
      careerStage: pick(row, FIELD_MAP.careerStage),
      seniority: pick(row, FIELD_MAP.seniority),
      targetRoles: splitList(pick(row, FIELD_MAP.targetRolesRaw)),
      topSkills: splitList(pick(row, FIELD_MAP.topSkillsRaw)),
      backgroundOverview: pick(row, FIELD_MAP.backgroundOverview),
      highlights: pick(row, FIELD_MAP.highlights),
      location: pick(row, FIELD_MAP.location),
      visa: pick(row, FIELD_MAP.visa),
      revisedResumeDoc: pick(row, FIELD_MAP.revisedResumeDoc),
      resumeLink: pick(row, FIELD_MAP.resumeLink),
      resumeText: null,
      resumeAccessible: false,
    };

    if (resumeFetcher) {
      const fileId = fileIdFromUrl(resumeDoc);
      if (fileId) {
        const cacheFile = path.join(resumeCacheDir, `${fileId}.txt`);
        if (fs.existsSync(cacheFile)) {
          candidate.resumeText = fs.readFileSync(cacheFile, 'utf8');
          candidate.resumeAccessible = true;
        } else {
          const text = await resumeFetcher(fileId).catch(() => null);
          if (text) {
            candidate.resumeText = text;
            candidate.resumeAccessible = true;
            fs.writeFileSync(cacheFile, text);
          } else {
            lockedResumes++; // locked / not shared -> skip, keep structured profile
          }
        }
      }
    }

    if (config.requireAccessibleResume && !candidate.resumeAccessible) continue;
    out.push(candidate);
  }

  const dest = path.resolve(ROOT, config.dataFile);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, JSON.stringify(out, null, 2));
  console.log(
    `Wrote ${out.length} candidates -> ${config.dataFile}\n` +
      `  within ${config.dateWindowMonths}mo of today (by "${config.dateColumn}"): kept ${out.length}, skipped ${skippedDate} out of window` +
      (withResumes ? `\n  resumes: ${out.filter((c) => c.resumeAccessible).length} open, ${lockedResumes} locked/skipped` : '\n  (structured only — pass --resumes to enrich)')
  );
}

// Resume fetching via Google APIs. Kept lazy so structured-only ingest needs
// no google dependency. Expects OAuth creds (see README).
async function loadResumeFetcher() {
  let google;
  try {
    ({ google } = await import('googleapis'));
  } catch {
    console.error('`googleapis` is not installed. Run: npm install googleapis');
    process.exit(1);
  }
  const credsPath = path.resolve(ROOT, 'credentials.json');
  const tokenPath = path.resolve(ROOT, 'token.json');
  if (!fs.existsSync(credsPath) || !fs.existsSync(tokenPath)) {
    console.error('Missing credentials.json / token.json for Google access. See README "Refreshing the index".');
    process.exit(1);
  }
  const creds = JSON.parse(fs.readFileSync(credsPath, 'utf8')).installed || JSON.parse(fs.readFileSync(credsPath, 'utf8')).web;
  const oauth2 = new google.auth.OAuth2(creds.client_id, creds.client_secret, creds.redirect_uris?.[0]);
  oauth2.setCredentials(JSON.parse(fs.readFileSync(tokenPath, 'utf8')));
  const drive = google.drive({ version: 'v3', auth: oauth2 });

  return async (fileId) => {
    // Google Doc -> export as plain text; other Drive files -> download.
    const meta = await drive.files.get({ fileId, fields: 'mimeType', supportsAllDrives: true });
    if (meta.data.mimeType === 'application/vnd.google-apps.document') {
      const res = await drive.files.export({ fileId, mimeType: 'text/plain' }, { responseType: 'text' });
      return typeof res.data === 'string' ? res.data : String(res.data);
    }
    // For PDFs/DOCX we only reliably read Google-native docs here; skip others.
    return null;
  };
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

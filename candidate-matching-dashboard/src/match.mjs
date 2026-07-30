// The matching engine.
//
// Flow for one search:
//   1. parseJobDescription()  -> one cheap Claude call turns the pasted JD into
//      structured requirements (titles, skills, seniority, keywords, ...).
//   2. firstPassRank()        -> a fast, no-LLM keyword pass scores EVERY
//      candidate on their structured profile and keeps the top N (shortlist).
//   3. deepScore()            -> Claude reads each shortlisted candidate (their
//      structured profile + full resume text when available) against the JD and
//      returns a 0-100 score, a 2-3 sentence "why they fit", and past roles.
//   4. return the best RESULTS_SIZE candidates.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config, rankWeights } from './config.mjs';
import { extractJSON } from './anthropic.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

// --------------------------------------------------------------------------
// Data loading
// --------------------------------------------------------------------------
let _cache = null;
export function loadCandidates() {
  if (_cache) return _cache;
  const file = path.resolve(ROOT, config.dataFile);
  if (!fs.existsSync(file)) {
    throw new Error(
      `Candidate index not found at ${file}. Run \`npm run ingest\` (see README) to build it.`
    );
  }
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  _cache = Array.isArray(parsed) ? parsed : parsed.candidates || [];
  return _cache;
}

// --------------------------------------------------------------------------
// Text utilities for the fast pass
// --------------------------------------------------------------------------
const STOPWORDS = new Set(
  'a an the and or for to of in on with at by from as is are be we you your our their they them this that will who what where when how role roles position positions job jobs work experience team teams company companies looking able strong plus etc into out over across per within must have has had can may across use using used year years'.split(
    /\s+/
  )
);

function tokenize(text) {
  if (!text) return [];
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9+#. ]/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^\.+|\.+$/g, ''))
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

// A single searchable blob of everything we know about a candidate structurally.
export function profileText(c) {
  return [
    c.name,
    c.currentTitle,
    c.currentCompany,
    c.field,
    c.careerStage,
    c.seniority,
    (c.targetRoles || []).join(', '),
    (c.topSkills || []).join(', '),
    c.backgroundOverview,
    c.highlights,
    c.location,
    c.resumeText, // present only for candidates with an accessible ("open") resume
  ]
    .filter(Boolean)
    .join('\n');
}

// --------------------------------------------------------------------------
// Step 1: parse the job description
// --------------------------------------------------------------------------
const PARSE_TOOL = {
  name: 'record_job_requirements',
  description: 'Record the structured requirements extracted from a job description.',
  input_schema: {
    type: 'object',
    properties: {
      titles: { type: 'array', items: { type: 'string' }, description: 'Role titles this JD is for, plus close synonyms.' },
      seniority: { type: 'string', description: 'e.g. intern, entry, mid, senior, lead, manager, director.' },
      field: { type: 'string', description: 'Primary field/industry, e.g. data analytics, pharmaceutical sales.' },
      mustHaveSkills: { type: 'array', items: { type: 'string' } },
      niceToHaveSkills: { type: 'array', items: { type: 'string' } },
      keywords: { type: 'array', items: { type: 'string' }, description: 'Other salient terms (tools, domains, certifications, responsibilities).' },
      location: { type: 'string', description: 'Location / remote policy if stated, else empty.' },
      summary: { type: 'string', description: 'One-sentence summary of the ideal candidate.' },
    },
    required: ['titles', 'mustHaveSkills', 'keywords', 'summary'],
  },
};

export async function parseJobDescription(jd) {
  const parsed = await extractJSON({
    model: config.parseModel,
    system:
      'You extract hiring requirements from a job description. Be specific and concise. ' +
      'Prefer concrete skills, tools, certifications, and role titles over generic fluff.',
    user: `Job description:\n\n${jd}`,
    tool: PARSE_TOOL,
  });
  // Normalize
  return {
    titles: parsed.titles || [],
    seniority: parsed.seniority || '',
    field: parsed.field || '',
    mustHaveSkills: parsed.mustHaveSkills || [],
    niceToHaveSkills: parsed.niceToHaveSkills || [],
    keywords: parsed.keywords || [],
    location: parsed.location || '',
    summary: parsed.summary || '',
  };
}

// --------------------------------------------------------------------------
// Step 2: fast keyword pre-rank (no LLM) over ALL candidates
// --------------------------------------------------------------------------
export function firstPassRank(candidates, req) {
  // Build a weighted term set from the parsed requirements.
  const weighted = new Map(); // term -> weight
  const add = (arr, weight) => {
    for (const phrase of arr || []) {
      for (const term of tokenize(phrase)) {
        weighted.set(term, Math.max(weighted.get(term) || 0, weight));
      }
    }
  };
  add(req.titles, rankWeights.title);
  add(req.mustHaveSkills, rankWeights.skill);
  add(req.niceToHaveSkills, rankWeights.skill * 0.6);
  add([req.field], rankWeights.field);
  add(req.keywords, rankWeights.keyword);

  const maxPossible = [...weighted.values()].reduce((a, b) => a + b, 0) || 1;

  const scored = candidates.map((c) => {
    const tokens = new Set(tokenize(profileText(c)));
    let raw = 0;
    const hits = [];
    for (const [term, weight] of weighted) {
      if (tokens.has(term)) {
        raw += weight;
        hits.push(term);
      }
    }
    return { candidate: c, prelimScore: raw / maxPossible, hits };
  });

  scored.sort((a, b) => b.prelimScore - a.prelimScore);
  return scored;
}

// --------------------------------------------------------------------------
// Step 3: deep scoring with Claude
// --------------------------------------------------------------------------
const SCORE_TOOL = {
  name: 'record_candidate_match',
  description: 'Record how well a candidate matches the job description.',
  input_schema: {
    type: 'object',
    properties: {
      score: { type: 'integer', minimum: 0, maximum: 100, description: 'Overall fit, 0-100.' },
      tier: { type: 'string', enum: ['Strong', 'Good', 'Possible', 'Weak'], description: 'Fit tier.' },
      whyFit: { type: 'string', description: '2-3 sentences on why this person is a great fit for THIS job. Reference concrete overlap.' },
      pastPositions: {
        type: 'array',
        description: 'The candidate\'s past positions, most recent first.',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            company: { type: 'string' },
            dates: { type: 'string', description: 'e.g. "2022-2024" or "" if unknown.' },
          },
          required: ['title', 'company'],
        },
      },
      strengths: { type: 'array', items: { type: 'string' }, description: 'Short bullet strengths vs the JD.' },
      gaps: { type: 'array', items: { type: 'string' }, description: 'Short bullet gaps/risks vs the JD.' },
    },
    required: ['score', 'tier', 'whyFit', 'pastPositions'],
  },
};

function candidateDossier(c) {
  const lines = [];
  lines.push(`Name: ${c.name || 'Unknown'}`);
  if (c.currentTitle || c.currentCompany)
    lines.push(`Current: ${[c.currentTitle, c.currentCompany].filter(Boolean).join(' @ ')}`);
  if (c.field) lines.push(`Field: ${c.field}`);
  if (c.careerStage) lines.push(`Career stage: ${c.careerStage}`);
  if (c.seniority) lines.push(`Seniority: ${c.seniority}`);
  if (c.targetRoles?.length) lines.push(`Target roles: ${c.targetRoles.join(', ')}`);
  if (c.topSkills?.length) lines.push(`Top skills: ${c.topSkills.join(', ')}`);
  if (c.location) lines.push(`Location: ${c.location}`);
  if (c.visa) lines.push(`Sponsorship: ${c.visa}`);
  if (c.backgroundOverview) lines.push(`\nBackground (self-described):\n${c.backgroundOverview}`);
  if (c.highlights) lines.push(`\nHighlights:\n${c.highlights}`);
  if (c.resumeText) lines.push(`\n--- FULL RESUME ---\n${c.resumeText}`);
  else lines.push(`\n(No full resume on file — matched on structured profile only.)`);
  return lines.join('\n');
}

export async function deepScore(candidate, jd, req) {
  const result = await extractJSON({
    model: config.matchModel,
    maxTokens: 1500,
    system:
      'You are a recruiter scoring one candidate against a specific job description for a ' +
      'career-services program. Score honestly: reward concrete, relevant overlap in skills, ' +
      'titles, domain, and seniority; penalize missing must-haves. The "whyFit" must be specific ' +
      'to this job and this person (name real skills/companies), not generic praise. Extract ' +
      'pastPositions from the resume when present, otherwise from the background text.',
    user:
      `JOB DESCRIPTION\n${jd}\n\n` +
      `IDEAL CANDIDATE (parsed): ${req.summary}\n` +
      `Must-have skills: ${req.mustHaveSkills.join(', ') || 'n/a'}\n\n` +
      `CANDIDATE\n${candidateDossier(candidate)}`,
    tool: SCORE_TOOL,
  });
  return result;
}

// Simple concurrency-limited map.
async function pool(items, limit, fn) {
  const results = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      results[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return results;
}

// --------------------------------------------------------------------------
// Orchestration
// --------------------------------------------------------------------------
export async function matchCandidates(jd, opts = {}) {
  const shortlistSize = opts.shortlistSize || config.shortlistSize;
  const resultsSize = opts.resultsSize || config.resultsSize;
  const minScore = opts.minScore ?? config.minScore;
  const onlyWithResume = opts.onlyWithResume || false;

  let candidates = loadCandidates();
  if (onlyWithResume) candidates = candidates.filter((c) => c.resumeAccessible && c.resumeText);
  if (!candidates.length) throw new Error('No candidates in the index.');

  const req = await parseJobDescription(jd);
  const ranked = firstPassRank(candidates, req);
  const shortlist = ranked.slice(0, shortlistSize);

  const scored = await pool(shortlist, config.concurrency, async ({ candidate }) => {
    try {
      const s = await deepScore(candidate, jd, req);
      return { candidate, ...s };
    } catch (err) {
      return { candidate, score: 0, tier: 'Weak', whyFit: `Scoring failed: ${err.message}`, pastPositions: [], error: true };
    }
  });

  scored.sort((a, b) => b.score - a.score);
  const qualifying = scored.filter((r) => r.score >= minScore).slice(0, resultsSize);
  const results = qualifying.map((r) => ({
    name: r.candidate.name,
    email: r.candidate.email,
    linkedin: r.candidate.linkedin,
    // Prefer the polished revised resume doc; fall back to the raw link. Points
    // straight at the Google Doc/Drive URL.
    resumeLink: r.candidate.revisedResumeDoc || r.candidate.resumeLink || null,
    hasFullResume: Boolean(r.candidate.resumeAccessible && r.candidate.resumeText),
    field: r.candidate.field,
    targetRoles: r.candidate.targetRoles || [],
    score: r.score,
    tier: r.tier,
    whyFit: r.whyFit,
    pastPositions: r.pastPositions || [],
    strengths: r.strengths || [],
    gaps: r.gaps || [],
  }));

  return {
    requirements: req,
    poolSize: candidates.length,
    shortlistSize: shortlist.length,
    minScore,
    qualifyingCount: results.length,
    results,
  };
}

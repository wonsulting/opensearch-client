// Central configuration. Everything here can be overridden with environment
// variables so you never have to touch code to tune the matcher.

const int = (v, d) => (v && !Number.isNaN(parseInt(v, 10)) ? parseInt(v, 10) : d);

export const config = {
  // --- Models -------------------------------------------------------------
  // Deep scoring reads each shortlisted candidate against the JD. Sonnet is a
  // good quality/cost balance; bump to claude-opus-5 for the strongest reads.
  matchModel: process.env.MATCH_MODEL || 'claude-sonnet-5',
  // The job description is parsed once per search into structured requirements.
  // Haiku is plenty for this and keeps it cheap/fast.
  parseModel: process.env.PARSE_MODEL || 'claude-haiku-4-5-20251001',

  // --- Search shape -------------------------------------------------------
  // The fast keyword pass ranks everyone, then forwards this many to Claude for
  // deep scoring. This is the pool the score>=minScore filter draws from, so
  // keep it generous enough to cover everyone who might clear the bar.
  shortlistSize: int(process.env.SHORTLIST_SIZE, 25),
  // Only show candidates scoring at or above this (0-100). All qualifying
  // candidates are shown regardless of count.
  minScore: int(process.env.MIN_SCORE, 60),
  // Hard safety cap on how many cards to render (very rarely hit).
  resultsSize: int(process.env.RESULTS_SIZE, 50),
  // How many deep-scoring Claude calls run at once.
  concurrency: int(process.env.MATCH_CONCURRENCY, 4),

  // --- Data / eligibility -------------------------------------------------
  // Only include members whose per-person date is within this many months of
  // today. We use "*first_purchase_date" (when they joined the program) because
  // Column H ("Date Created") is the sheet-export date and is identical across
  // rows, which would make the window a no-op. Override with DATE_COLUMN if you
  // want a different column (e.g. 'Date Created' or '*Last Engaged Date').
  dateWindowMonths: int(process.env.DATE_WINDOW_MONTHS, 12),
  dateColumn: process.env.DATE_COLUMN || '*first_purchase_date',

  // If true, only candidates whose resume document was accessible ("open") are
  // ingested. If false (default), locked-resume members are still included and
  // matched on their structured profile — the UI flags who has a full resume.
  requireAccessibleResume: process.env.REQUIRE_OPEN_RESUME === 'true',

  // --- Server -------------------------------------------------------------
  port: int(process.env.PORT, 3000),

  // Where the built candidate index lives.
  dataFile: process.env.DATA_FILE || 'data/candidates.json',
};

// Weights for the fast keyword pre-rank (higher = matters more when shortlisting).
export const rankWeights = {
  skill: 3,
  title: 3,
  keyword: 1,
  field: 2,
};

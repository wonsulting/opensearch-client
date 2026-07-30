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
  // The fast keyword pass ranks everyone, then forwards this many to Claude.
  shortlistSize: int(process.env.SHORTLIST_SIZE, 12),
  // How many final candidates the dashboard shows.
  resultsSize: int(process.env.RESULTS_SIZE, 8),
  // How many deep-scoring Claude calls run at once.
  concurrency: int(process.env.MATCH_CONCURRENCY, 4),

  // --- Data / eligibility -------------------------------------------------
  // Only include members whose sheet "Date Created" (Column H) is within this
  // many months of today. Per the program owner's instruction.
  //
  // NOTE: In the current export, Column H looks like the sheet-export date (it
  // is identical across rows), which would make this filter a no-op. If that is
  // the case, set DATE_COLUMN to a real per-person date such as
  // "*first_purchase_date" and re-run ingest.
  dateWindowMonths: int(process.env.DATE_WINDOW_MONTHS, 12),
  dateColumn: process.env.DATE_COLUMN || 'Date Created',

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

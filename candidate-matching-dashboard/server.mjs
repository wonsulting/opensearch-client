import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './src/config.mjs';
import { loadCandidates, matchCandidates } from './src/match.mjs';
import {
  authEnabled,
  requireAuth,
  loginPageHandler,
  loginHandler,
  logoutHandler,
} from './src/auth.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));

// Auth: login routes are open; everything after the gate requires a session.
app.get('/login', loginPageHandler);
app.post('/login', loginHandler);
app.get('/logout', logoutHandler);
app.use(requireAuth);

app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (_req, res) => {
  let count = 0;
  let error = null;
  try {
    count = loadCandidates().length;
  } catch (e) {
    error = e.message;
  }
  res.json({
    ok: !error && Boolean(process.env.ANTHROPIC_API_KEY),
    candidateCount: count,
    hasApiKey: Boolean(process.env.ANTHROPIC_API_KEY),
    authEnabled,
    withFullResume: (() => {
      try {
        return loadCandidates().filter((c) => c.resumeAccessible && c.resumeText).length;
      } catch {
        return 0;
      }
    })(),
    defaults: { shortlistSize: config.shortlistSize, resultsSize: config.resultsSize },
    error,
  });
});

app.post('/api/match', async (req, res) => {
  const { jobDescription, options } = req.body || {};
  if (!jobDescription || jobDescription.trim().length < 30) {
    return res.status(400).json({ error: 'Please paste a fuller job description (at least a few sentences).' });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(500).json({ error: 'ANTHROPIC_API_KEY is not set on the server. Add it to .env and restart.' });
  }
  try {
    const result = await matchCandidates(jobDescription, options || {});
    res.json(result);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

app.listen(config.port, () => {
  console.log(`\n  Candidate Matching Dashboard`);
  console.log(`  → http://localhost:${config.port}\n`);
  console.log(`  Login: ${authEnabled ? 'shared password required (APP_PASSWORD set)' : 'open — no password (set APP_PASSWORD to require login)'}`);
  if (!process.env.ANTHROPIC_API_KEY) {
    console.log('  ⚠  ANTHROPIC_API_KEY not set — copy .env.example to .env and add your key.');
  }
  console.log('');
});

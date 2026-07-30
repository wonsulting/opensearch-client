const $ = (s) => document.querySelector(s);

async function refreshStatus() {
  const el = $('#status');
  try {
    const r = await fetch('/api/health');
    const h = await r.json();
    if (h.authEnabled) $('#logout').classList.remove('hidden');
    if (!h.candidateCount) {
      el.textContent = 'No candidate index — run `npm run ingest`';
      el.className = 'status bad';
    } else if (!h.hasApiKey) {
      el.textContent = `${h.candidateCount} candidates · ⚠ no API key set`;
      el.className = 'status bad';
    } else {
      el.textContent = `${h.candidateCount} candidates · ${h.withFullResume} with full resume`;
      el.className = 'status ok';
    }
  } catch {
    el.textContent = 'Server unreachable';
    el.className = 'status bad';
  }
}

function chip(text) {
  const s = document.createElement('span');
  s.className = 'chip';
  s.textContent = text;
  return s;
}

function renderRequirements(req) {
  const el = $('#reqSummary');
  el.classList.remove('hidden');
  el.innerHTML = `<strong>Reading for:</strong> ${escape(req.summary || '')}`;
  const chips = document.createElement('div');
  chips.className = 'chips';
  [...(req.titles || []), ...(req.mustHaveSkills || [])].slice(0, 12).forEach((t) => chips.appendChild(chip(t)));
  el.appendChild(chips);
}

function escape(s) {
  const d = document.createElement('div');
  d.textContent = s == null ? '' : String(s);
  return d.innerHTML;
}

function renderCard(c) {
  const tpl = $('#cardTpl').content.cloneNode(true);
  tpl.querySelector('.ring').style.setProperty('--pct', c.score);
  tpl.querySelector('.score').textContent = c.score;
  const tier = tpl.querySelector('.tier');
  tier.textContent = c.tier;
  tier.classList.add(c.tier);

  tpl.querySelector('.name').textContent = c.name;

  const links = tpl.querySelector('.links');
  if (c.linkedin) links.appendChild(anchor(normalizeUrl(c.linkedin), 'LinkedIn'));
  if (c.resumeLink) links.appendChild(anchor(c.resumeLink, 'Resume'));
  if (c.email) links.appendChild(anchor('mailto:' + c.email, 'Email'));
  const badge = document.createElement('span');
  badge.className = 'badge' + (c.hasFullResume ? ' full' : '');
  badge.textContent = c.hasFullResume ? 'full resume' : 'profile only';
  links.appendChild(badge);

  tpl.querySelector('.whyfit').textContent = c.whyFit;

  const pos = tpl.querySelector('.poslist');
  if (c.pastPositions?.length) {
    c.pastPositions.forEach((p) => {
      const li = document.createElement('li');
      li.innerHTML = `${escape(p.title)} <span class="co">· ${escape(p.company)}${p.dates ? ' · ' + escape(p.dates) : ''}</span>`;
      pos.appendChild(li);
    });
  } else {
    tpl.querySelector('.positions').style.display = 'none';
  }

  fillList(tpl.querySelector('.strengths ul'), c.strengths, tpl.querySelector('.strengths'));
  fillList(tpl.querySelector('.gaps ul'), c.gaps, tpl.querySelector('.gaps'));
  return tpl;
}

function fillList(ul, items, container) {
  if (!items || !items.length) {
    container.style.display = 'none';
    return;
  }
  items.forEach((t) => {
    const li = document.createElement('li');
    li.textContent = t;
    ul.appendChild(li);
  });
}

function anchor(href, text) {
  const a = document.createElement('a');
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener';
  a.textContent = text;
  return a;
}
function normalizeUrl(u) {
  return /^https?:\/\//i.test(u) ? u : 'https://' + u;
}

async function run() {
  const jd = $('#jd').value.trim();
  if (jd.length < 30) {
    alert('Paste a fuller job description first.');
    return;
  }
  const btn = $('#run');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>Matching…';
  $('#results').innerHTML = '';
  $('#empty').classList.add('hidden');
  $('#reqSummary').classList.add('hidden');

  try {
    const r = await fetch('/api/match', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jobDescription: jd,
        options: {
          minScore: parseInt($('#minScore').value, 10),
          shortlistSize: parseInt($('#shortlistSize').value, 10),
          onlyWithResume: $('#onlyResume').checked,
        },
      }),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'Request failed');

    renderRequirements(data.requirements);
    const results = $('#results');
    if (!data.results.length) {
      $('#empty').textContent = `No members scored ${data.minScore} or higher for this role. Try lowering the min score, broadening the description, or turning off the resume-only filter.`;
      $('#empty').classList.remove('hidden');
    } else {
      data.results.forEach((c) => results.appendChild(renderCard(c)));
      const note = document.createElement('p');
      note.style.cssText = 'color:var(--muted);font-size:12px;text-align:center;margin-top:10px';
      note.textContent = `${data.qualifyingCount} member${data.qualifyingCount === 1 ? '' : 's'} scored ${data.minScore}+ · deep-scored the ${data.shortlistSize} closest of ${data.poolSize} eligible.`;
      results.appendChild(note);
    }
  } catch (e) {
    $('#empty').textContent = 'Error: ' + e.message;
    $('#empty').classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Find candidates';
  }
}

$('#run').addEventListener('click', run);
$('#jd').addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') run();
});
refreshStatus();

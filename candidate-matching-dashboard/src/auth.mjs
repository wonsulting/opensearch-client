// Minimal shared-password gate (no external deps).
//
// Enabled only when APP_PASSWORD is set (so local `npm start` stays password-
// free, and the hosted deploy is protected). On correct password we set an
// HttpOnly cookie holding an HMAC token; the token is derived from the password,
// so changing APP_PASSWORD instantly logs everyone out.
import crypto from 'node:crypto';

const PASSWORD = process.env.APP_PASSWORD || '';
const SECRET =
  process.env.SESSION_SECRET ||
  (PASSWORD ? crypto.createHash('sha256').update('cm|' + PASSWORD).digest('hex') : 'dev-secret');
const COOKIE = 'cm_auth';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export const authEnabled = Boolean(PASSWORD);

function token() {
  return crypto.createHmac('sha256', SECRET).update('authorized').digest('hex');
}

function parseCookies(header = '') {
  return Object.fromEntries(
    header
      .split(';')
      .map((v) => v.trim())
      .filter(Boolean)
      .map((p) => {
        const i = p.indexOf('=');
        return [p.slice(0, i), decodeURIComponent(p.slice(i + 1))];
      })
  );
}

function safeEqual(a, b) {
  const ab = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

export function isAuthed(req) {
  if (!authEnabled) return true;
  const t = parseCookies(req.headers.cookie)[COOKIE];
  return Boolean(t) && safeEqual(t, token());
}

export function requireAuth(req, res, next) {
  if (isAuthed(req)) return next();
  if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'Not authenticated.' });
  return res.redirect('/login');
}

export function loginPageHandler(_req, res) {
  res.type('html').send(loginPage());
}

export function loginHandler(req, res) {
  const password = (req.body && req.body.password) || '';
  if (authEnabled && safeEqual(password, PASSWORD)) {
    res.setHeader(
      'Set-Cookie',
      `${COOKIE}=${token()}; HttpOnly; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax`
    );
    return res.redirect('/');
  }
  return res.status(401).type('html').send(loginPage('Incorrect password. Try again.'));
}

export function logoutHandler(_req, res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax`);
  res.redirect('/login');
}

function loginPage(error = '') {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1.0"/>
<title>Sign in · Candidate Matcher</title>
<style>
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0f1420;color:#e8ecf5;
    font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
  .box{background:#171e2e;border:1px solid #2a3450;border-radius:16px;padding:32px;width:320px;text-align:center}
  .dot{width:14px;height:14px;border-radius:50%;margin:0 auto 14px;
    background:linear-gradient(135deg,#5b8cff,#38d39f);box-shadow:0 0 18px #5b8cff}
  h1{font-size:18px;margin:0 0 4px}
  p.sub{color:#93a0bd;font-size:13px;margin:0 0 20px}
  input{width:100%;box-sizing:border-box;padding:12px;border-radius:10px;background:#0f1420;
    border:1px solid #2a3450;color:#e8ecf5;font-size:15px}
  input:focus{outline:none;border-color:#5b8cff}
  button{width:100%;margin-top:12px;padding:12px;border:0;border-radius:10px;color:#fff;font-size:15px;
    font-weight:600;cursor:pointer;background:linear-gradient(135deg,#5b8cff,#6f6bff)}
  .err{color:#ff8080;font-size:13px;margin-top:12px;min-height:16px}
</style></head>
<body>
  <form class="box" method="POST" action="/login">
    <div class="dot"></div>
    <h1>Candidate Matcher</h1>
    <p class="sub">Wonsulting Job Search Program</p>
    <input type="password" name="password" placeholder="Team password" autofocus autocomplete="current-password"/>
    <button type="submit">Sign in</button>
    <div class="err">${error}</div>
  </form>
</body></html>`;
}

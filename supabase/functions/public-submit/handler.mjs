// "public-submit": the only way for a visitor who is not signed in to send a
// concern report or feedback once the CAPTCHA is switched on.
//
// 1. Checks the Cloudflare Turnstile token with Cloudflare. A passed check also
//    earns a short pass (10 minutes, for the same connection), so a visitor
//    sending several saved reports is asked once. The pass is signed with the
//    service key, which never leaves the server; hourly limits still apply.
// 2. Passes the record to the database function ft_public_submit (the only
//    thing the service key is used for here), with a one-way fingerprint of
//    the sender's address (x-ft-source) so the hourly limit still counts each
//    sender separately.
//
// Secret to set (Supabase → Edge Functions → Secrets):
//   TURNSTILE_SECRET_KEY  from the Cloudflare Turnstile widget
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
//
// Plain JavaScript with no imports, so the tests can run it in Node.

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const MAX_BODY = 3_000_000; // reports may carry one compressed photo

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
};
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });

export function senderAddress(req) {
  const h = req.headers;
  return (h.get('cf-connecting-ip') || h.get('x-real-ip') || (h.get('x-forwarded-for') || '').split(',')[0] || '').trim();
}

async function fingerprint(address) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('findmytree:' + address)));
  return [...bytes].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
}

export const PASS_MS = 10 * 60 * 1000;
async function sign(env, text) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('findmytree-pass:' + env.SUPABASE_SERVICE_ROLE_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function makePass(env, source, now) { const exp = now + PASS_MS; return exp + '.' + await sign(env, exp + ':' + source); }
async function passOk(env, pass, source, now) {
  if (typeof pass !== 'string' || pass.length > 200) return false;
  const [exp, mac] = pass.split('.');
  if (!/^\d{13}$/.test(exp || '') || Number(exp) < now || Number(exp) > now + PASS_MS) return false;
  const want = await sign(env, exp + ':' + source);
  if (!mac || mac.length !== want.length) return false;
  let d = 0; for (let i = 0; i < want.length; i++) d |= want.charCodeAt(i) ^ mac.charCodeAt(i);
  return d === 0;
}

export async function handle(req, env, fetchImpl = fetch, now = Date.now()) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'Use POST.' });
  if (!env.TURNSTILE_SECRET_KEY || !env.SUPABASE_SERVICE_ROLE_KEY || !env.SUPABASE_URL) return reply(503, { error: 'Sending is not set up yet. Please try again later.' });

  const text = await req.text();
  if (text.length > MAX_BODY) return reply(413, { error: 'This submission is too large.' });
  let body;
  try { body = JSON.parse(text); } catch { return reply(400, { error: 'Invalid request.' }); }
  const { kind, token, record, pass } = body || {};
  if (!['report', 'feedback'].includes(kind) || !record || typeof record !== 'object') return reply(400, { error: 'Invalid request.' });

  const address = senderAddress(req);
  const source = address ? await fingerprint(address) : '';
  let passed = Boolean(pass) && await passOk(env, pass, source, now), newPass = passed ? pass : null;
  if (!passed) {
    if (typeof token !== 'string' || !token || token.length > 4096) return reply(403, { error: 'Please complete the person check, then try again.', code: 'captcha' });
    const check = new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token });
    if (address) check.set('remoteip', address);
    let verdict;
    try { verdict = await (await fetchImpl(VERIFY_URL, { method: 'POST', body: check })).json(); }
    catch { return reply(502, { error: 'The person check could not be reached. Please try again.' }); }
    if (!verdict?.success) return reply(403, { error: 'The person check did not pass. Please try again.', code: 'captcha' });
    newPass = await makePass(env, source, now);
  }

  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const headers = { apikey: key, 'content-type': 'application/json' };
  if (key.startsWith('eyJ')) headers.authorization = 'Bearer ' + key;
  if (source) headers['x-ft-source'] = source;

  let payload;
  if (kind === 'report') {
    const { p_id, p_data, p_recorded_at } = record;
    if (typeof p_id !== 'string' || !p_data || typeof p_data !== 'object') return reply(400, { error: 'Invalid request.' });
    payload = { p_kind: 'report', p_id, p_data, p_recorded_at };
  } else {
    const { message, contact, page } = record;
    if (typeof message !== 'string' || !message.trim()) return reply(400, { error: 'Invalid request.' });
    payload = { p_kind: 'feedback', p_id: null, p_data: { message, contact: typeof contact === 'string' ? contact : '', page: typeof page === 'string' ? page : '' }, p_recorded_at: new Date().toISOString() };
  }
  const target = '/rest/v1/rpc/ft_public_submit';

  let res;
  try { res = await fetchImpl(env.SUPABASE_URL.replace(/\/$/, '') + target, { method: 'POST', headers, body: JSON.stringify(payload) }); }
  catch { return reply(502, { error: 'The database could not be reached. Please try again.' }); }
  if (res.ok) return reply(200, { ok: true, pass: newPass });
  let detail = {};
  try { detail = await res.json(); } catch {}
  // Database messages (e.g. the hourly limit) are written for people: pass them on.
  return reply(res.status >= 500 ? 502 : 400, { error: detail.message || 'Could not send. Please try again.', pass: newPass });
}

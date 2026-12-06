// Tests the "public-submit" Edge Function logic with a fake Cloudflare and database.
import assert from 'node:assert/strict';
import { handle } from '../../supabase/functions/public-submit/handler.mjs';

const env = { TURNSTILE_SECRET_KEY: 'ts-secret', SUPABASE_URL: 'https://db.example', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test' };
function fake({ pass = true, db = { status: 200, body: {} } } = {}) {
  const calls = [];
  const f = async (url, opts) => {
    calls.push({ url, opts });
    if (url.includes('turnstile')) return new Response(JSON.stringify({ success: pass }));
    return new Response(JSON.stringify(db.body), { status: db.status });
  };
  return { f, calls };
}
const post = (body, headers = {}) => new Request('https://fn.example/public-submit', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.9', ...headers }, body: JSON.stringify(body) });
const report = { kind: 'report', token: 'tok', record: { p_id: '0f8fad5b-d9cb-469f-a165-70867728950e', p_kind: 'trees', p_data: { lat: 3.1, lng: 101.6, issue: 'Leaning' }, p_recorded_at: '2026-12-05T01:00:00Z' } };

// Preflight
let r = await handle(new Request('https://fn.example', { method: 'OPTIONS' }), env, fake().f);
assert.equal(r.status, 204); assert.equal(r.headers.get('access-control-allow-origin'), '*');

// Not configured
r = await handle(post(report), { ...env, TURNSTILE_SECRET_KEY: '' }, fake().f);
assert.equal(r.status, 503);

// No token: Cloudflare and the database are never called
let k = fake(); r = await handle(post({ ...report, token: '' }), env, k.f);
assert.equal(r.status, 403); assert.equal((await r.json()).code, 'captcha'); assert.equal(k.calls.length, 0);

// Failed check: the database is never called
k = fake({ pass: false }); r = await handle(post(report), env, k.f);
assert.equal(r.status, 403); assert.equal(k.calls.length, 1);
assert.equal(new URLSearchParams(k.calls[0].opts.body).get('remoteip'), '203.0.113.9');
assert.equal(new URLSearchParams(k.calls[0].opts.body).get('secret'), 'ts-secret');

// Report passes: forwarded as a report (never another kind) with the service key and fingerprint
k = fake(); r = await handle(post(report), env, k.f);
assert.equal(r.status, 200, await r.clone().text());
const fwd = k.calls[1];
assert.equal(fwd.url, 'https://db.example/rest/v1/rpc/ft_public_submit');
assert.equal(fwd.opts.headers.apikey, 'sb_secret_test'); assert.equal(fwd.opts.headers.authorization, undefined);
assert.match(fwd.opts.headers['x-ft-source'], /^[0-9a-f]{32}$/);
assert(!fwd.opts.headers['x-ft-source'].includes('203'), 'address is not sent in clear');
assert.equal(JSON.parse(fwd.opts.body).p_kind, 'report'); assert.equal(JSON.parse(fwd.opts.body).p_data.issue, 'Leaning');
// Same address, same fingerprint; another address, another one
k = fake(); await handle(post(report), env, k.f); const again = k.calls[1].opts.headers['x-ft-source'];
assert.equal(again, fwd.opts.headers['x-ft-source']);
k = fake(); await handle(post(report, { 'cf-connecting-ip': '198.51.100.7' }), env, k.f);
assert.notEqual(k.calls[1].opts.headers['x-ft-source'], again);

// Feedback passes: only message, contact and page are forwarded
k = fake({ db: { status: 201, body: {} } });
r = await handle(post({ kind: 'feedback', token: 'tok', record: { message: 'Great app', contact: '', page: 'trees', created_by: 'someone' } }), env, k.f);
assert.equal(r.status, 200);
assert.equal(k.calls[1].url, 'https://db.example/rest/v1/rpc/ft_public_submit');
assert.equal(JSON.parse(k.calls[1].opts.body).p_kind, 'feedback');
assert.deepEqual(JSON.parse(k.calls[1].opts.body).p_data, { message: 'Great app', contact: '', page: 'trees' });
// A legacy JWT service key is also sent as a bearer token
k = fake(); await handle(post(report), { ...env, SUPABASE_SERVICE_ROLE_KEY: 'eyJlegacy' }, k.f);
assert.equal(k.calls[1].opts.headers.authorization, 'Bearer eyJlegacy');

// Database refusal (hourly limit) is passed on in words
k = fake({ db: { status: 400, body: { message: 'Too many submissions in the last hour. Please wait a while and try again.' } } });
r = await handle(post(report), env, k.f);
assert.equal(r.status, 400); assert.match((await r.json()).error, /Too many submissions/);

// A passed check earns a 10-minute pass for the same connection: no second check.
const T0 = 1_800_000_000_000;
k = fake(); r = await handle(post(report), env, k.f, T0);
const { pass } = await r.json(); assert.match(pass, /^\d{13}\.[0-9a-f]{64}$/);
const { token: _t, ...noToken } = report;
k = fake(); r = await handle(post({ ...noToken, pass }), env, k.f, T0 + 5 * 60 * 1000);
assert.equal(r.status, 200); assert.equal(k.calls.length, 1, 'database only: Cloudflare not asked again'); assert.equal((await r.json()).pass, pass);
// ...but not after 10 minutes, not from another connection, and not if altered.
for (const [p, when, ip] of [[pass, T0 + 11 * 60 * 1000, '203.0.113.9'], [pass, T0 + 60000, '198.51.100.7'], [pass.slice(0, -1) + (pass.endsWith('0') ? '1' : '0'), T0 + 60000, '203.0.113.9'], [(T0 + 9 * 60 * 1000) + '.' + pass.split('.')[1], T0 + 60000, '203.0.113.9']]) {
  k = fake(); r = await handle(post({ ...noToken, pass: p }, { 'cf-connecting-ip': ip }), env, k.f, when);
  assert.equal(r.status, 403, 'pass refused'); assert.equal(k.calls.length, 0);
}
// A different server key cannot make or read passes.
k = fake(); r = await handle(post({ ...noToken, pass }), { ...env, SUPABASE_SERVICE_ROLE_KEY: 'other' }, k.f, T0 + 60000); assert.equal(r.status, 403);
// A refused record still hands back the pass, so a retry needs no new check.
k = fake({ db: { status: 400, body: { message: 'Too many submissions in the last hour.' } } });
r = await handle(post(report), env, k.f, T0); assert.match((await r.json()).pass, /^\d{13}\./);

// Bad requests
for (const bad of [{ kind: 'trees', token: 'tok', record: {} }, { kind: 'feedback', token: 'tok', record: { message: ' ' } }, { kind: 'report', token: 'tok', record: { p_data: {} } }]) {
  k = fake(); r = await handle(post(bad), env, k.f); assert.equal(r.status, 400); assert.equal(k.calls.length, bad.kind === 'trees' ? 0 : 1);
}
r = await handle(new Request('https://fn.example', { method: 'GET' }), env, fake().f); assert.equal(r.status, 405);
console.log('public-submit function tests passed');

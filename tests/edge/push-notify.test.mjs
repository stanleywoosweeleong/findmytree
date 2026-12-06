// Tests the "push-notify" Edge Function. Messages are decrypted here with
// node:crypto (HMAC-based HKDF, createECDH, aes-128-gcm), separately from the
// WebCrypto code that encrypts them, following RFC 8291 / RFC 8188.
import assert from 'node:assert/strict';
import nodeCrypto from 'node:crypto';
import { handle, encrypt, vapidHeader, newKeys, b64u, unb64u, localize, pushHostOk, forgetCachedKeys } from '../../supabase/functions/push-notify/handler.mjs';

const hmac = (key, data) => nodeCrypto.createHmac('sha256', key).update(data).digest();
const expand = (prk, info, len) => hmac(prk, Buffer.concat([Buffer.from(info), Buffer.from([1])])).subarray(0, len);

function phone() {
  const ecdh = nodeCrypto.createECDH('prime256v1'); ecdh.generateKeys();
  const auth = nodeCrypto.randomBytes(16);
  return { ecdh, auth, p256dh: b64u(ecdh.getPublicKey()), authText: b64u(auth) };
}
function decrypt(body, ph) {
  body = Buffer.from(body);
  const salt = body.subarray(0, 16), rs = body.readUInt32BE(16), idlen = body[20];
  const asPublic = body.subarray(21, 21 + idlen), sealed = body.subarray(21 + idlen);
  assert.equal(rs, 4096); assert.equal(idlen, 65);
  const shared = ph.ecdh.computeSecret(asPublic);
  const prkKey = hmac(ph.auth, shared);
  const ikm = expand(prkKey, Buffer.concat([Buffer.from('WebPush: info\0'), ph.ecdh.getPublicKey(), asPublic]), 32);
  const prk = hmac(salt, ikm);
  const cek = expand(prk, 'Content-Encoding: aes128gcm\0', 16), nonce = expand(prk, 'Content-Encoding: nonce\0', 12);
  const d = nodeCrypto.createDecipheriv('aes-128-gcm', cek, nonce);
  d.setAuthTag(sealed.subarray(sealed.length - 16));
  const plain = Buffer.concat([d.update(sealed.subarray(0, sealed.length - 16)), d.final()]);
  assert.equal(plain[plain.length - 1], 2, 'last-record delimiter');
  return plain.subarray(0, plain.length - 1).toString();
}

// 1. Encryption: a phone can read the message; another phone cannot.
const a = phone(), b = phone();
const text = JSON.stringify({ title: 'New report: Fallen tree', body: 'Jalan Push, Petaling ✓' });
const box = await encrypt(text, a.p256dh, a.authText);
assert.equal(decrypt(box, a), text);
assert.throws(() => decrypt(box, b));
assert.notDeepEqual(await encrypt(text, a.p256dh, a.authText), box, 'fresh key and salt every time');

// 2. VAPID: signed by the app key, for the push service's origin, not expired.
const keys = await newKeys();
assert.equal(unb64u(keys.publicKey).length, 65);
const header = await vapidHeader('https://fcm.googleapis.com/fcm/send/abc', keys, 1000);
const [, token, k] = header.match(/^vapid t=([^,]+), k=(.+)$/);
assert.equal(k, keys.publicKey);
const [h, c, s] = token.split('.');
const claims = JSON.parse(Buffer.from(c, 'base64url'));
assert.deepEqual(claims, { aud: 'https://fcm.googleapis.com', exp: 1000 + 12 * 3600, sub: 'https://stanleywoosweeleong.github.io/findmytree/' });
assert.deepEqual(JSON.parse(Buffer.from(h, 'base64url')), { typ: 'JWT', alg: 'ES256' });
const point = unb64u(keys.publicKey);
const verifyKey = nodeCrypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64u(point.slice(1, 33)), y: b64u(point.slice(33)) }, format: 'jwk' });
assert(nodeCrypto.verify('sha256', Buffer.from(h + '.' + c), { key: verifyKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')), 'VAPID signature verifies');

// 3. The whole flow with a fake database and push services.
const env = { SUPABASE_URL: 'https://db.example', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test' };
const SECRET = 'poke-secret-123';
let stored = null, forgotten = [], doneIds = [], dbCalls = 0; const delivered = [];
const feedback = { kind: 'feedback', title: 'New feedback', body: 'Hello', url: './?feedback=1', tag: 'feedback-1' };
const queue = [
  { id: 1, endpoint: 'https://fcm.googleapis.com/fcm/send/a', p256dh: a.p256dh, auth: a.authText, lang: 'ms', payload: feedback },
  { id: 2, endpoint: 'https://web.push.apple.com/b', p256dh: b.p256dh, auth: b.authText, lang: 'en', payload: feedback },
  { id: 3, endpoint: 'https://fcm.googleapis.com/fcm/send/busy', p256dh: a.p256dh, auth: a.authText, lang: 'en', payload: feedback },
  { id: 4, endpoint: 'https://fcm.googleapis.com/fcm/send/badkeys', p256dh: 'not-a-key', auth: a.authText, lang: 'en', payload: feedback },
  { id: 5, endpoint: 'https://evil.example/collect', p256dh: a.p256dh, auth: a.authText, lang: 'en', payload: feedback },
  { id: 6, endpoint: 'https://fcm.googleapis.com/fcm/send/rejected', p256dh: a.p256dh, auth: a.authText, lang: 'en', payload: feedback },
];
const fakeFetch = async (url, opts) => {
  if (url.startsWith('https://db.example/rest/v1/rpc/')) {
    dbCalls++;
    assert.equal(opts.headers.apikey, 'sb_secret_test');
    const name = url.split('/').pop(), args = JSON.parse(opts.body);
    if (name === 'ft_push_keys') { if (args.p_public && !stored) stored = { public_key: args.p_public, private_key: args.p_private, poke_secret: SECRET }; return new Response(JSON.stringify([stored || { public_key: null, private_key: null, poke_secret: SECRET }])); }
    if (name === 'ft_push_take') return new Response(JSON.stringify(queue.splice(0)));
    if (name === 'ft_push_done') { doneIds.push(...args.p_ids); return new Response(null, { status: 204 }); }
    if (name === 'ft_push_forget') { forgotten.push(...args.p_endpoints); return new Response(null, { status: 204 }); }
  }
  assert(!url.includes('evil.example'), 'never sends to a host that is not a push service');
  delivered.push({ url, opts });
  return new Response('', { status: url.includes('apple') ? 410 : url.endsWith('/busy') ? 503 : url.endsWith('/rejected') ? 400 : 201 });
};
const post = (headers = {}) => handle(new Request('https://fn.example/push-notify', { method: 'POST', body: '{}', headers }), env, fakeFetch);
let r = await handle(new Request('https://fn.example/push-notify'), env, fakeFetch);
const { publicKey } = await r.json();
assert.equal(publicKey, stored.public_key, 'key created once and kept');
const callsAfterFirst = dbCalls;
r = await handle(new Request('https://fn.example/push-notify'), env, fakeFetch);
assert.equal((await r.json()).publicKey, publicKey, 'same key next time');
assert.equal(dbCalls, callsAfterFirst, 'the key is kept in memory: no database call');
// Only the database (with the secret) can make it send.
r = await post(); assert.equal(r.status, 401);
r = await post({ 'x-ft-poke': 'wrong-secret-12' }); assert.equal(r.status, 401);
assert.equal(dbCalls, callsAfterFirst, 'refused calls do not reach the database');
assert.equal(queue.length, 6, 'nothing taken by refused calls');
r = await post({ 'x-ft-poke': SECRET });
assert.deepEqual(await r.json(), { sent: 1, gone: 3, retry: 1, queued: 6 });
assert.deepEqual(doneIds.sort(), [1, 6], 'delivered and permanently refused alerts are done; the busy one stays queued');
assert.deepEqual(forgotten.sort(), ['https://evil.example/collect', 'https://fcm.googleapis.com/fcm/send/badkeys', 'https://web.push.apple.com/b'], 'gone phones, unusable keys and non-push hosts forgotten');
const toA = delivered.find(d => d.url.endsWith('/a'));
assert.equal(toA.opts.headers['content-encoding'], 'aes128gcm'); assert.equal(toA.opts.headers.ttl, '86400');
assert.match(toA.opts.headers.authorization, new RegExp('^vapid t=.+, k=' + publicKey + '$'));
assert.deepEqual(JSON.parse(decrypt(toA.opts.body, a)), { title: 'Maklum balas baharu', body: 'Hello', url: './?feedback=1', tag: 'feedback-1' }, 'sent in the phone\'s language');
// A push service that does not answer: kept for a retry.
const offline = async (url, opts) => url.startsWith('https://db.example') ? fakeFetch(url, opts) : Promise.reject(new TypeError('fetch failed'));
queue.push({ id: 7, endpoint: 'https://fcm.googleapis.com/fcm/send/a', p256dh: a.p256dh, auth: a.authText, lang: 'en', payload: feedback });
doneIds = [];
r = await handle(new Request('https://fn.example/push-notify', { method: 'POST', body: '{}', headers: { 'x-ft-poke': SECRET } }), env, offline);
assert.deepEqual(await r.json(), { sent: 0, gone: 0, retry: 1, queued: 1 }); assert.deepEqual(doneIds, []);
// Push services accepted by the database and the sender.
for (const ok of ['https://fcm.googleapis.com/fcm/send/x', 'https://web.push.apple.com/QK', 'https://api.push.apple.com/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2-sg2p.notify.windows.com/w/?token=x']) assert(pushHostOk(ok), ok);
for (const bad of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.example/x', 'https://evil.example/fcm.googleapis.com/', 'https://localhost/x']) assert(!pushHostOk(bad), bad);

// 4. Alert text in the phone's language; English when unknown or from an older queue.
const council = { kind: 'report-council', problem: 'Fallen tree', place: 'Jalan Push, Petaling', council: 'MBPJ', title: 'Report for MBPJ: Fallen tree', body: 'Jalan Push, Petaling', url: './?report=1', tag: 'report-1' };
assert.deepEqual(localize(council, 'ms'), { title: 'Laporan untuk MBPJ: Pokok tumbang', body: 'Jalan Push, Petaling', url: './?report=1', tag: 'report-1' });
assert.equal(localize(council, 'zh').title, 'MBPJ的报告：树木倒下');
assert.equal(localize(council, 'ta').title, 'MBPJ — புகார்: விழுந்த மரம்');
assert.deepEqual(localize(council, 'en'), { title: 'Report for MBPJ: Fallen tree', body: 'Jalan Push, Petaling', url: './?report=1', tag: 'report-1' });
assert.deepEqual(localize({ kind: 'report-new', problem: 'Something odd', place: '', title: 'New report: Something odd', body: 'Location on the map' }, 'zh'), { title: '新报告：Something odd', body: '地图上的位置', url: undefined, tag: undefined }, 'unknown problem kept as written');
assert.equal(localize({ kind: 'report-council', problem: 'Leaning tree', place: 'X', council: null }, 'ms').title, 'Laporan untuk PBT anda: Pokok condong');
assert.deepEqual(localize({ title: 'Old', body: 'x' }, 'ms'), { title: 'Old', body: 'x', url: undefined, tag: undefined }, 'older queue rows stay English');
// Empty queue: nothing sent.
r = await post({ 'x-ft-poke': SECRET });
assert.deepEqual(await r.json(), { sent: 0, gone: 0, retry: 0, queued: 0 });
// Not configured.
r = await handle(new Request('https://fn.example/push-notify'), {}, fakeFetch); assert.equal(r.status, 503);
// Before the database has a secret, nothing can make it send.
forgetCachedKeys(); stored = { ...stored, poke_secret: null };
r = await post({ 'x-ft-poke': 'anything-at-all' }); assert.equal(r.status, 401);
console.log('push-notify function tests passed');

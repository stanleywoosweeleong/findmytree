// "push-notify": sends FindMyTree phone notifications (Web Push).
//
// GET  -> {publicKey}: the key a phone needs to subscribe. Created on first use
//         and kept in the database (ft_push_keys), so no secret is set by hand.
// POST -> sends whatever the database has queued (ft_push_take) and forgets
//         subscriptions the phone's push service says are gone. The database
//         calls this after queuing; calling it again only empties the queue.
//
// Messages are encrypted for each phone (RFC 8291, aes128gcm) and signed with
// the app's key (VAPID, RFC 8292), using only WebCrypto, so Node can test it.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.

const SUBJECT = 'https://stanleywoosweeleong.github.io/findmytree/';
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
};
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });

const enc = new TextEncoder();
export const b64u = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64u = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4)), c => c.charCodeAt(0));
const concat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; } return out; };
async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

// New signing key pair: public as the 65-byte point, private as a JWK string.
export async function newKeys() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return { publicKey: b64u(await crypto.subtle.exportKey('raw', pair.publicKey)), privateKey: JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)) };
}

// VAPID header for one push service (the audience is the endpoint's origin).
export async function vapidHeader(endpoint, keys, now = Math.floor(Date.now() / 1000)) {
  const header = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: now + 12 * 3600, sub: SUBJECT })));
  const key = await crypto.subtle.importKey('jwk', JSON.parse(keys.privateKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(header + '.' + claims));
  return `vapid t=${header}.${claims}.${b64u(signature)}, k=${keys.publicKey}`;
}

// Encrypt a message for one phone (one aes128gcm record).
export async function encrypt(payload, p256dh, authSecret, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const uaPublic = unb64u(p256dh), auth = unb64u(authSecret);
  const local = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
  const ua = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: ua }, local.privateKey, 256));
  const ikm = await hkdf(auth, shared, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(enc.encode(payload), new Uint8Array([2]))));
  const head = new Uint8Array(21); head.set(salt, 0); new DataView(head.buffer).setUint32(16, 4096); head[20] = asPublic.length;
  return concat(head, asPublic, sealed);
}

// Alert text in each phone's language (the language the app was set to when
// notifications were turned on or last changed). Words match the app's own.
const TEXT = {
  ms: { 'report-new': 'Laporan baharu: {p}', 'report-council': 'Laporan untuk {c}: {p}', yours: 'PBT anda', feedback: 'Maklum balas baharu', map: 'Lokasi pada peta' },
  zh: { 'report-new': '新报告：{p}', 'report-council': '{c}的报告：{p}', yours: '你的地方政府', feedback: '新反馈', map: '地图上的位置' },
  ta: { 'report-new': 'புதிய புகார்: {p}', 'report-council': '{c} — புகார்: {p}', yours: 'உங்கள் உள்ளாட்சி', feedback: 'புதிய கருத்து', map: 'வரைபடத்தில் உள்ள இடம்' },
};
const PROBLEMS = {
  'Broken / fallen branch': ['Dahan patah / tumbang', '树枝折断 / 掉落', 'உடைந்த / விழுந்த கிளை'],
  'Leaning tree': ['Pokok condong', '树木倾斜', 'சாய்ந்த மரம்'],
  'Damaged trunk': ['Batang rosak', '树干受损', 'சேதமடைந்த அடிமரம்'],
  'Unhealthy leaves': ['Daun tidak sihat', '叶子不健康', 'நலமற்ற இலைகள்'],
  'Fallen tree': ['Pokok tumbang', '树木倒下', 'விழுந்த மரம்'],
  'Record is wrong / duplicate': ['Rekod salah / berganda', '记录错误 / 重复', 'பதிவு தவறு / நகல்'],
  'Other concern': ['Masalah lain', '其他问题', 'பிற பிரச்சினை'],
  'Tree concern': ['Masalah pokok', '树木问题', 'மரப் பிரச்சினை'],
};
export function localize(payload, lang) {
  const t = TEXT[lang], { kind, ...rest } = payload || {};
  if (!t || !kind || (kind !== 'feedback' && !t[kind])) return { title: rest.title, body: rest.body, url: rest.url, tag: rest.tag };
  const out = { body: rest.body, url: rest.url, tag: rest.tag };
  if (kind === 'feedback') out.title = t.feedback; // the message itself stays as written
  else {
    const p = PROBLEMS[rest.problem]?.[['ms', 'zh', 'ta'].indexOf(lang)] ?? rest.problem;
    out.title = t[kind].replace('{c}', rest.council || t.yours).replace('{p}', p);
    out.body = rest.place || t.map;
  }
  return out;
}

async function rpc(env, fetchImpl, name, args = {}) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const headers = { apikey: key, 'content-type': 'application/json' };
  if (key.startsWith('eyJ')) headers.authorization = 'Bearer ' + key;
  const res = await fetchImpl(env.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/rpc/' + name, { method: 'POST', headers, body: JSON.stringify(args) });
  if (!res.ok) throw Error(name + ': HTTP ' + res.status + ' ' + await res.text());
  return res.status === 204 ? null : res.json();
}

async function keys(env, fetchImpl) {
  let [row] = await rpc(env, fetchImpl, 'ft_push_keys');
  if (!row?.public_key) { const fresh = await newKeys(); [row] = await rpc(env, fetchImpl, 'ft_push_keys', { p_public: fresh.publicKey, p_private: fresh.privateKey }); }
  return { publicKey: row.public_key, privateKey: row.private_key };
}

export async function handle(req, env, fetchImpl = fetch) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (!env.SUPABASE_SERVICE_ROLE_KEY || !env.SUPABASE_URL) return reply(503, { error: 'Notifications are not set up.' });
  try {
    const k = await keys(env, fetchImpl);
    if (req.method === 'GET') return reply(200, { publicKey: k.publicKey });
    if (req.method !== 'POST') return reply(405, { error: 'Use GET or POST.' });
    const rows = await rpc(env, fetchImpl, 'ft_push_take') || [];
    const gone = [];
    let sent = 0;
    await Promise.allSettled(rows.map(async r => {
      const body = await encrypt(JSON.stringify(localize(r.payload, r.lang)), r.p256dh, r.auth);
      const res = await fetchImpl(r.endpoint, { method: 'POST', body, headers: {
        authorization: await vapidHeader(r.endpoint, k), 'content-encoding': 'aes128gcm',
        'content-type': 'application/octet-stream', ttl: '86400', urgency: 'high' } });
      if (res.status === 404 || res.status === 410) gone.push(r.endpoint);
      else if (res.ok) sent++;
      else console.log('push refused', res.status, new URL(r.endpoint).host, await res.text().catch(() => ''));
    }));
    if (gone.length) await rpc(env, fetchImpl, 'ft_push_forget', { p_endpoints: gone });
    return reply(200, { sent, gone: gone.length, queued: rows.length });
  } catch (e) {
    console.log('push-notify failed', e.message);
    return reply(502, { error: 'Could not send notifications.' });
  }
}

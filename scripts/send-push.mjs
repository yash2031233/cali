// Sends one Web Push "wake-up" to the phone. The phone's service worker picks the message.
// Env: PUSH_SUB (subscription JSON from the app), VAPID_PRIVATE_JWK (private key JWK), FORCE=true to skip the time check.
import crypto from 'node:crypto';

const TZ = 'America/New_York';
const SLOTS = ['15:45', '16:45', '20:15']; // local times; a run within -10/+50 min of one counts

const parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date());
const h = Number(parts.find((p) => p.type === 'hour').value), m = Number(parts.find((p) => p.type === 'minute').value);
const now = h * 60 + m;
const inSlot = SLOTS.some((s) => { const [sh, sm] = s.split(':').map(Number); const t = sh * 60 + sm; return now >= t - 10 && now < t + 50; });
// Training days only: Monday, Wednesday, Friday. Rest days get no notifications.
const weekday = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short' }).format(new Date());
if (process.env.FORCE !== 'true' && !['Mon', 'Wed', 'Fri'].includes(weekday)) { console.log(`${weekday} is a rest day. Skipping.`); process.exit(0); }
if (process.env.FORCE !== 'true' && !inSlot) { console.log(`Not a notification slot (${h}:${String(m).padStart(2, '0')} ${TZ}). Skipping.`); process.exit(0); }

if (!process.env.PUSH_SUB || !process.env.VAPID_PRIVATE_JWK) { console.error('Missing PUSH_SUB or VAPID_PRIVATE_JWK secret.'); process.exit(1); }
const sub = JSON.parse(process.env.PUSH_SUB);
const jwk = JSON.parse(process.env.VAPID_PRIVATE_JWK);
const b64u = (b) => Buffer.from(b).toString('base64url');
const hkdf = (salt, ikm, info, len) => Buffer.from(crypto.hkdfSync('sha256', ikm, salt, info, len));

// VAPID JWT (ES256)
const aud = new URL(sub.endpoint).origin;
const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
const claims = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://yash2031233.github.io/cali/' }));
const key = crypto.createPrivateKey({ key: jwk, format: 'jwk' });
const sig = crypto.sign('sha256', Buffer.from(`${head}.${claims}`), { key, dsaEncoding: 'ieee-p1363' });
const jwt = `${head}.${claims}.${b64u(sig)}`;
const vapidPub = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]);

// Payload encryption (RFC 8291, aes128gcm)
function encrypt(text) {
  const uaPub = Buffer.from(sub.keys.p256dh, 'base64url');
  const auth = Buffer.from(sub.keys.auth, 'base64url');
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const asPub = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPub);
  const ikm = hkdf(auth, shared, Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, asPub]), 32);
  const salt = crypto.randomBytes(16);
  const cek = hkdf(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdf(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const body = Buffer.concat([c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPub.length]), asPub, body]);
}

const body = encrypt(JSON.stringify({ t: Date.now() }));
const res = await fetch(sub.endpoint, {
  method: 'POST',
  headers: {
    TTL: '3600', Urgency: 'high',
    'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream',
    Authorization: `vapid t=${jwt}, k=${b64u(vapidPub)}`,
  },
  body,
});
console.log(`Push sent: HTTP ${res.status} ${await res.text()}`);
if (res.status === 404 || res.status === 410) console.error('The phone subscription expired. Re-enable notifications in the app and update the PUSH_SUB secret.');
if (res.status >= 400) process.exit(1);

import { Hono } from 'hono';
import { AppEnv } from '../types';
import { normalizePhone } from '../lib/validate';
import { fail, now } from '../lib/http';
import { hmac, randomOtp, safeEqual, secretOf } from '../lib/crypto';
import { deliverOtp } from '../lib/whatsapp';
import { createSession, destroySession, loadUser } from '../lib/session';
import { auditStmt } from '../lib/audit';

export const OTP_TTL_MS = 5 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
const RESEND_GAP_MS = 60 * 1000;
const SENDS_PER_HOUR = 5;

const auth = new Hono<AppEnv>();

const codeHash = (secret: string, phone: string, code: string) => hmac(secret, `otp:${phone}:${code}`);

auth.post('/request-otp', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const phone = normalizePhone(body.phone);
  if (!phone) fail(400, 'رقم الجوال غير صحيح — اكتب 8 أرقام');

  const user = await c.env.DB.prepare('SELECT id FROM users WHERE phone = ? AND active = 1').bind(phone).first();
  // نفس الرد سواء كان الرقم مسجلاً أو لا، حتى لا يُعرف من هو مسجّل
  const generic = { ok: true, message: 'إذا كان الرقم مسجلاً فسيصلك رمز الدخول عبر الواتساب', ttl: OTP_TTL_MS / 1000 };
  if (!user) return c.json(generic);

  const t = now();
  const prev = await c.env.DB.prepare('SELECT created_at, sent_count, window_start FROM otp_codes WHERE phone = ?').bind(phone).first<any>();
  let sentCount = 1;
  let windowStart = t;
  if (prev) {
    if (t - prev.created_at < RESEND_GAP_MS) fail(429, 'انتظر دقيقة قبل طلب رمز جديد');
    if (t - prev.window_start < 3600_000) {
      if (prev.sent_count >= SENDS_PER_HOUR) fail(429, 'طلبت رموزاً كثيرة، حاول بعد ساعة');
      sentCount = prev.sent_count + 1;
      windowStart = prev.window_start;
    }
  }

  const code = randomOtp();
  await c.env.DB.prepare(
    `INSERT INTO otp_codes (phone, code_hash, expires_at, attempts, sent_count, window_start, created_at)
     VALUES (?,?,?,0,?,?,?)
     ON CONFLICT(phone) DO UPDATE SET code_hash=excluded.code_hash, expires_at=excluded.expires_at, attempts=0,
       sent_count=excluded.sent_count, window_start=excluded.window_start, created_at=excluded.created_at`,
  ).bind(phone, await codeHash(secretOf(c.env), phone, code), t + OTP_TTL_MS, sentCount, windowStart, t).run();

  if (!(await deliverOtp(c.env, phone, code))) fail(503, 'تعذّر إرسال الرمز حالياً، حاول لاحقاً');
  return c.json(generic);
});

auth.post('/verify-otp', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const phone = normalizePhone(body.phone);
  const code = typeof body.code === 'string' ? body.code.replace(/[٠-٩]/g, (d: string) => String(d.charCodeAt(0) - 0x0660)).trim() : '';
  if (!phone || !/^\d{6}$/.test(code)) fail(400, 'اكتب الرمز المكوّن من 6 أرقام');

  const row = await c.env.DB.prepare('SELECT code_hash, expires_at, attempts FROM otp_codes WHERE phone = ?').bind(phone).first<any>();
  if (!row || row.expires_at < now()) fail(400, 'الرمز منتهي أو غير موجود — اطلب رمزاً جديداً');
  if (row.attempts >= OTP_MAX_ATTEMPTS) fail(429, 'تجاوزت عدد المحاولات — اطلب رمزاً جديداً');

  // نحجز المحاولة قبل المقارنة، والشرط يمنع تجاوز الحد بطلبات متزامنة
  const inc = await c.env.DB.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE phone = ? AND attempts < ?')
    .bind(phone, OTP_MAX_ATTEMPTS).run();
  if (!inc.meta.changes) fail(429, 'تجاوزت عدد المحاولات — اطلب رمزاً جديداً');

  const ok = safeEqual(await codeHash(secretOf(c.env), phone, code), row.code_hash);
  if (!ok) {
    const left = OTP_MAX_ATTEMPTS - row.attempts - 1;
    fail(400, left > 0 ? `الرمز غير صحيح — بقي ${left} محاولات` : 'الرمز غير صحيح — تجاوزت عدد المحاولات، اطلب رمزاً جديداً');
  }

  await c.env.DB.prepare('DELETE FROM otp_codes WHERE phone = ?').bind(phone).run();
  const user = await c.env.DB.prepare('SELECT id, name, role FROM users WHERE phone = ? AND active = 1').bind(phone).first<any>();
  if (!user) fail(403, 'الحساب غير مفعّل');

  await createSession(c, user.id);
  await auditStmt(c, 'login', 'session', user.id, null, null, { id: user.id, name: user.name }).run();
  return c.json({ ok: true, role: user.role });
});

auth.post('/logout', async (c) => {
  const u = await loadUser(c);
  await destroySession(c);
  if (u) await auditStmt(c, 'logout', 'session', u.id, null, null, u).run();
  return c.json({ ok: true });
});

export default auth;

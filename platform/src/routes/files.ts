import { Hono } from 'hono';
import { AppEnv } from '../types';
import { intParam } from '../lib/http';
import { verifyFileSig } from '../lib/files';

/**
 * عرض المرفقات. الرابط الموقّع يصدر فقط بعد فحص الصلاحية في GET /api/lessons/:id،
 * وينتهي بعد 10 دقائق. الحاوية (R2) نفسها خاصة وليس لها رابط عام.
 */
const files = new Hono<AppEnv>();

files.get('/:id', async (c) => {
  const id = intParam(c.req.param('id'));
  if (!(await verifyFileSig(c.env, id, c.req.query('exp'), c.req.query('sig')))) {
    return c.text('انتهت صلاحية الرابط — افتح الدرس من جديد', 403);
  }
  const a = await c.env.DB.prepare('SELECT r2_key, filename, mime FROM attachments WHERE id = ?').bind(id).first<any>();
  if (!a) return c.text('الملف غير موجود', 404);
  const obj = await c.env.FILES.get(a.r2_key);
  if (!obj) return c.text('الملف غير موجود', 404);
  const exp = Number(c.req.query('exp'));
  const maxAge = Math.max(0, exp - Math.floor(Date.now() / 1000));
  return new Response(obj.body, {
    headers: {
      'content-type': a.mime,
      'content-length': String(obj.size),
      'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(a.filename)}`,
      'cache-control': `private, max-age=${maxAge}`,
      'x-content-type-options': 'nosniff',
      // sandbox يمنع عارض PDF في Chrome، فنطبّقه على الصور فقط
      'content-security-policy': a.mime === 'application/pdf' ? "default-src 'none'; object-src 'self'" : "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      'referrer-policy': 'no-referrer',
    },
  });
});

export default files;

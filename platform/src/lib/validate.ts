import { fail } from './http';
import { ROLES, Role } from '../types';

/** يقبل 8 أرقام كويتية، مع أو بدون +965 / 00965، ويعيدها 8 أرقام */
export function normalizePhone(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  // تحويل الأرقام العربية الهندية إلى لاتينية
  let s = input.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[\s\-()]/g, '');
  s = s.replace(/^(\+|00)?965/, '');
  return /^[124569]\d{7}$/.test(s) ? s : null;
}

export function str(v: unknown, field: string, { min = 1, max = 200, optional = false } = {}): string {
  if (v === undefined || v === null || v === '') {
    if (optional) return '';
    fail(400, `الحقل «${field}» مطلوب`);
  }
  if (typeof v !== 'string') fail(400, `الحقل «${field}» غير صالح`);
  const t = v.trim();
  if (t.length < min && !optional) fail(400, `الحقل «${field}» مطلوب`);
  if (t.length > max) fail(400, `الحقل «${field}» أطول من المسموح (${max})`);
  return t;
}

export function optInt(v: unknown, field: string): number | null {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) fail(400, `الحقل «${field}» غير صالح`);
  return n;
}

export function role(v: unknown): Role {
  if (typeof v !== 'string' || !ROLES.includes(v as Role)) fail(400, 'الدور غير صالح');
  return v as Role;
}

/** يستخرج معرّف فيديو يوتيوب من أي صيغة رابط معروفة */
export function youtubeId(v: unknown): string | null {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string') fail(400, 'رابط يوتيوب غير صالح');
  const s = v.trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  let u: URL;
  try { u = new URL(s); } catch { fail(400, 'رابط يوتيوب غير صالح'); }
  const host = u.hostname.replace(/^(www\.|m\.)/, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = u.pathname.slice(1);
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v');
    else {
      const m = u.pathname.match(/^\/(embed|shorts|live|v)\/([\w-]{11})/);
      if (m) id = m[2];
    }
  }
  if (!id || !/^[\w-]{11}$/.test(id)) fail(400, 'رابط يوتيوب غير صالح');
  return id;
}

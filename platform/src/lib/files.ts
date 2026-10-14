import { hmac, safeEqual, secretOf } from './crypto';
import { Env } from '../types';

export const SIGNED_URL_TTL_SEC = 10 * 60;
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

/** الأنواع المسموحة وتواقيعها الثنائية — لا نثق بنوع الملف الذي يعلنه المتصفح */
const KINDS: { mime: string; ext: string; test: (b: Uint8Array) => boolean }[] = [
  { mime: 'application/pdf', ext: 'pdf', test: (b) => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 },
  { mime: 'image/png', ext: 'png', test: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { mime: 'image/jpeg', ext: 'jpg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/webp', ext: 'webp', test: (b) => b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50 },
  { mime: 'image/gif', ext: 'gif', test: (b) => b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 },
];

export function sniff(head: Uint8Array) {
  return KINDS.find((k) => k.test(head)) ?? null;
}

export async function signFileUrl(env: Env, attachmentId: number): Promise<{ url: string; expires: number }> {
  const exp = Math.floor(Date.now() / 1000) + SIGNED_URL_TTL_SEC;
  const sig = await hmac(secretOf(env), `file:${attachmentId}:${exp}`);
  return { url: `/files/${attachmentId}?exp=${exp}&sig=${sig}`, expires: exp };
}

export async function verifyFileSig(env: Env, attachmentId: number, exp: string | undefined, sig: string | undefined): Promise<boolean> {
  if (!exp || !sig || !/^\d+$/.test(exp) || !/^[0-9a-f]{64}$/.test(sig)) return false;
  if (Number(exp) < Math.floor(Date.now() / 1000)) return false;
  // لا نقبل توقيعاً صلاحيته أبعد من المدة المسموحة (حماية لو تسرّب المفتاح وصُنعت روابط طويلة)
  if (Number(exp) > Math.floor(Date.now() / 1000) + SIGNED_URL_TTL_SEC + 60) return false;
  return safeEqual(await hmac(secretOf(env), `file:${attachmentId}:${exp}`), sig);
}

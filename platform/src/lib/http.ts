import { HTTPException } from 'hono/http-exception';

export const now = () => Date.now();

export function fail(status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 429 | 503, message: string): never {
  throw new HTTPException(status, { message });
}

export function forbid(): never {
  fail(403, 'لا تملك صلاحية الوصول إلى هذا المحتوى');
}

export function intParam(v: string | undefined): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) fail(400, 'معرّف غير صالح');
  return n;
}

export function clientIp(req: Request): string | null {
  return req.headers.get('cf-connecting-ip') || null;
}

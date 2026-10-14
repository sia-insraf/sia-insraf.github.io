import { Context } from 'hono';
import { AppEnv } from '../types';
import { clientIp, now } from './http';

export type AuditAction = 'create' | 'update' | 'delete' | 'login' | 'logout';

/** يبني جملة إدراج في سجل التدقيق لتُنفَّذ في نفس الـ batch مع التعديل نفسه */
export function auditStmt(
  c: Context<AppEnv>,
  action: AuditAction,
  entity: string,
  entityId: string | number | null,
  before: unknown = null,
  after: unknown = null,
  actor?: { id: number; name: string },
): D1PreparedStatement {
  const u = actor ?? c.get('user');
  return c.env.DB.prepare(
    `INSERT INTO audit_log (user_id, user_name, action, entity, entity_id, before_json, after_json, ip, created_at)
     VALUES (?,?,?,?,?,?,?,?,?)`,
  ).bind(
    u?.id ?? null,
    u?.name ?? null,
    action,
    entity,
    entityId === null ? null : String(entityId),
    before === null ? null : JSON.stringify(before),
    after === null ? null : JSON.stringify(after),
    clientIp(c.req.raw),
    now(),
  );
}

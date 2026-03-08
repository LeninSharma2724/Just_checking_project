import { Context, Next } from 'koa';
import { getPool } from '../db';

export async function securityLogger(ctx: Context, next: Next) {
  await next();

  if (!ctx.path.startsWith('/api')) return;

  const eventType = getSecurityEventType(ctx);
  if (!eventType) return;

  const db = getPool();
  try {
    await db.execute(
      `INSERT INTO security_logs (event_type, ip_address, method, path, status_code, user_id, username, detail)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        eventType,
        ctx.ip || 'unknown',
        ctx.method,
        ctx.path,
        ctx.status,
        ctx.state.user?.id || null,
        ctx.state.user?.username || null,
        getSecurityDetail(ctx, eventType),
      ]
    );
  } catch (err) {
    console.error('Security logging error:', err);
  }
}

function getSecurityEventType(ctx: Context): string | null {
  if (ctx.path === '/api/auth/login' && ctx.method === 'POST') {
    return ctx.status === 200 ? 'LOGIN_SUCCESS' : 'LOGIN_FAILURE';
  }

  if (ctx.path === '/api/auth/register' && ctx.method === 'POST') {
    return ctx.status === 201 ? 'REGISTER_SUCCESS' : 'REGISTER_FAILURE';
  }

  if (ctx.status === 401) return 'UNAUTHORIZED_ACCESS';
  if (ctx.status === 403) return 'FORBIDDEN_ACCESS';

  if (ctx.method === 'DELETE' && ctx.status < 400) return 'RESOURCE_DELETED';

  return null;
}

function getSecurityDetail(ctx: Context, eventType: string): string {
  switch (eventType) {
    case 'LOGIN_FAILURE':
      return 'Failed login attempt';
    case 'LOGIN_SUCCESS':
      return `User ${ctx.state.user?.username || 'unknown'} logged in`;
    case 'REGISTER_SUCCESS':
      return 'New user registered';
    case 'REGISTER_FAILURE':
      return 'Failed registration attempt';
    case 'UNAUTHORIZED_ACCESS':
      return `Unauthorized request to ${ctx.method} ${ctx.path}`;
    case 'FORBIDDEN_ACCESS':
      return `Forbidden request to ${ctx.method} ${ctx.path}`;
    case 'RESOURCE_DELETED':
      return `Resource deleted at ${ctx.path} by ${ctx.state.user?.username || 'unknown'}`;
    default:
      return '';
  }
}

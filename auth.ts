import { Context, Next } from 'koa';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.SESSION_SECRET || 'default-secret-key';

export type Scope =
  | 'read:currencies'
  | 'write:currencies'
  | 'read:rates'
  | 'write:rates'
  | 'read:conversions'
  | 'write:conversions'
  | 'read:users'
  | 'write:users';

const ADMIN_SCOPES: Scope[] = [
  'read:currencies',
  'write:currencies',
  'read:rates',
  'write:rates',
  'read:conversions',
  'write:conversions',
  'read:users',
  'write:users',
];

const USER_SCOPES: Scope[] = [
  'read:currencies',
  'read:rates',
  'read:conversions',
  'write:conversions',
  'read:users',
];

export function getScopesForRole(role: 'admin' | 'user'): Scope[] {
  return role === 'admin' ? ADMIN_SCOPES : USER_SCOPES;
}

export interface JwtPayload {
  id: number;
  username: string;
  role: 'admin' | 'user';
  scopes: Scope[];
}

export function generateToken(payload: {
  id: number;
  username: string;
  role: 'admin' | 'user';
}): string {
  const scopes = getScopesForRole(payload.role);
  return jwt.sign({ ...payload, scopes }, JWT_SECRET, { expiresIn: '24h' });
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, JWT_SECRET) as JwtPayload;
}

export async function authenticate(ctx: Context, next: Next) {
  const authHeader = ctx.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    ctx.status = 401;
    ctx.body = { success: false, message: 'Authentication required' };
    return;
  }

  try {
    const token = authHeader.split(' ')[1];
    const decoded = verifyToken(token);
    ctx.state.user = decoded;
    await next();
  } catch (err) {
    ctx.status = 401;
    ctx.body = { success: false, message: 'Invalid or expired token' };
  }
}

export async function requireAdmin(ctx: Context, next: Next) {
  if (!ctx.state.user || ctx.state.user.role !== 'admin') {
    ctx.status = 403;
    ctx.body = { success: false, message: 'Admin access required' };
    return;
  }
  await next();
}

export function requireScope(scope: Scope) {
  return async (ctx: Context, next: Next) => {
    const user = ctx.state.user;
    if (!user || !user.scopes || !user.scopes.includes(scope)) {
      ctx.status = 403;
      ctx.body = {
        success: false,
        message: `Insufficient scope. Required: ${scope}`,
      };
      return;
    }
    await next();
  };
}

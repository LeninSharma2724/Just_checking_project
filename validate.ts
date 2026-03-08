import { Context, Next } from 'koa';

export function validateJson(requiredFields: string[]) {
  return async (ctx: Context, next: Next) => {
    const body = ctx.request.body as Record<string, any>;

    if (!body || typeof body !== 'object') {
      ctx.status = 400;
      ctx.body = { success: false, message: 'Request body must be valid JSON' };
      return;
    }

    const missingFields = requiredFields.filter(
      (field) =>
        !(field in body) ||
        body[field] === undefined ||
        body[field] === null ||
        body[field] === ''
    );

    if (missingFields.length > 0) {
      ctx.status = 400;
      ctx.body = {
        success: false,
        message: `Missing required fields: ${missingFields.join(', ')}`,
      };
      return;
    }

    await next();
  };
}

export function validateContentType() {
  return async (ctx: Context, next: Next) => {
    if (['POST', 'PUT', 'PATCH'].includes(ctx.method)) {
      if (ctx.path.startsWith('/api')) {
        const contentType = ctx.headers['content-type'];
        if (!contentType || !contentType.includes('application/json')) {
          ctx.status = 415;
          ctx.body = {
            success: false,
            message: 'Content-Type must be application/json',
          };
          return;
        }
      }
    }
    await next();
  };
}

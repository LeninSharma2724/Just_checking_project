import { Context, Next } from 'koa';

export function requireDeleteConfirmation() {
  return async (ctx: Context, next: Next) => {
    if (ctx.method === 'DELETE') {
      const confirmHeader = ctx.headers['x-confirm-delete'];
      if (!confirmHeader || confirmHeader !== 'true') {
        ctx.status = 400;
        ctx.body = {
          success: false,
          message:
            'Destructive action requires X-Confirm-Delete: true header',
        };
        return;
      }
    }
    await next();
  };
}

export function parsePagination(ctx: Context): {
  page: number;
  limit: number;
  offset: number;
} {
  const page = Math.max(1, parseInt(ctx.query.page as string) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(ctx.query.limit as string) || 25));
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

export function setPaginationHeaders(
  ctx: Context,
  total: number,
  page: number,
  limit: number
) {
  const totalPages = Math.ceil(total / limit);
  ctx.set('X-Total-Count', String(total));
  ctx.set('X-Page', String(page));
  ctx.set('X-Per-Page', String(limit));
  ctx.set('X-Total-Pages', String(totalPages));

  const links: string[] = [];
  const baseUrl = `${ctx.protocol}://${ctx.host}${ctx.path}`;

  if (page > 1) {
    links.push(`<${baseUrl}?page=1&limit=${limit}>; rel="first"`);
    links.push(`<${baseUrl}?page=${page - 1}&limit=${limit}>; rel="prev"`);
  }
  if (page < totalPages) {
    links.push(`<${baseUrl}?page=${page + 1}&limit=${limit}>; rel="next"`);
    links.push(`<${baseUrl}?page=${totalPages}&limit=${limit}>; rel="last"`);
  }

  if (links.length > 0) {
    ctx.set('Link', links.join(', '));
  }
}

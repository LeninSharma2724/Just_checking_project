import Router from '@koa/router';
import { getPool } from '../db';
import { authenticate, requireAdmin, requireScope } from '../middleware/auth';
import { validateJson } from '../middleware/validate';
import { requireDeleteConfirmation, parsePagination, setPaginationHeaders } from '../middleware/data-protection';
import type { RowDataPacket } from 'mysql2';

const router = new Router({ prefix: '/api/currencies' });

router.get('/', authenticate, requireScope('read:currencies'), async (ctx) => {
  const db = getPool();
  const { page, limit, offset } = parsePagination(ctx);

  const [countResult] = await db.execute<RowDataPacket[]>(
    'SELECT COUNT(*) as total FROM currencies'
  );
  const total = countResult[0].total;

  const [rows] = await db.execute<RowDataPacket[]>(
    'SELECT * FROM currencies ORDER BY code LIMIT ? OFFSET ?',
    [limit, offset]
  );

  setPaginationHeaders(ctx, total, page, limit);
  ctx.body = { success: true, data: rows };
});

router.get('/:id', authenticate, requireScope('read:currencies'), async (ctx) => {
  const db = getPool();
  const [rows] = await db.execute<RowDataPacket[]>(
    'SELECT * FROM currencies WHERE id = ?',
    [ctx.params.id]
  );

  if (rows.length === 0) {
    ctx.status = 404;
    ctx.body = { success: false, message: 'Currency not found' };
    return;
  }

  ctx.body = { success: true, data: rows[0] };
});

router.post(
  '/',
  authenticate,
  requireAdmin,
  requireScope('write:currencies'),
  validateJson(['code', 'name', 'symbol']),
  async (ctx) => {
    const { code, name, symbol } = ctx.request.body as {
      code: string;
      name: string;
      symbol: string;
    };
    const db = getPool();

    try {
      const [result] = await db.execute(
        'INSERT INTO currencies (code, name, symbol) VALUES (?, ?, ?)',
        [code.toUpperCase(), name, symbol]
      );

      const insertId = (result as any).insertId;
      ctx.status = 201;
      ctx.body = {
        success: true,
        data: { id: insertId, code: code.toUpperCase(), name, symbol },
      };
    } catch (err: any) {
      if (err.code === 'ER_DUP_ENTRY') {
        ctx.status = 409;
        ctx.body = {
          success: false,
          message: 'Currency code already exists',
        };
      } else {
        throw err;
      }
    }
  }
);

router.put(
  '/:id',
  authenticate,
  requireAdmin,
  requireScope('write:currencies'),
  validateJson(['code', 'name', 'symbol']),
  async (ctx) => {
    const { code, name, symbol } = ctx.request.body as {
      code: string;
      name: string;
      symbol: string;
    };
    const db = getPool();

    const [result] = await db.execute(
      'UPDATE currencies SET code = ?, name = ?, symbol = ? WHERE id = ?',
      [code.toUpperCase(), name, symbol, ctx.params.id]
    );

    if ((result as any).affectedRows === 0) {
      ctx.status = 404;
      ctx.body = { success: false, message: 'Currency not found' };
      return;
    }

    ctx.body = {
      success: true,
      data: {
        id: Number(ctx.params.id),
        code: code.toUpperCase(),
        name,
        symbol,
      },
    };
  }
);

router.delete(
  '/:id',
  authenticate,
  requireAdmin,
  requireScope('write:currencies'),
  requireDeleteConfirmation(),
  async (ctx) => {
    const db = getPool();

    const [result] = await db.execute(
      'DELETE FROM currencies WHERE id = ?',
      [ctx.params.id]
    );

    if ((result as any).affectedRows === 0) {
      ctx.status = 404;
      ctx.body = { success: false, message: 'Currency not found' };
      return;
    }

    ctx.body = { success: true, message: 'Currency deleted' };
  }
);

export default router;

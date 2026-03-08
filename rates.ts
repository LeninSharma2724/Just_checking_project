import Router from '@koa/router';
import { getPool } from '../db';
import { authenticate, requireAdmin, requireScope } from '../middleware/auth';
import { validateJson } from '../middleware/validate';
import { requireDeleteConfirmation, parsePagination, setPaginationHeaders } from '../middleware/data-protection';
import type { RowDataPacket } from 'mysql2';

const router = new Router({ prefix: '/api/rates' });

router.get('/', authenticate, requireScope('read:rates'), async (ctx) => {
  const db = getPool();
  const { page, limit, offset } = parsePagination(ctx);

  const [countResult] = await db.execute<RowDataPacket[]>(
    'SELECT COUNT(*) as total FROM exchange_rates'
  );
  const total = countResult[0].total;

  const [rows] = await db.execute<RowDataPacket[]>(
    `SELECT er.*,
      bc.name as base_currency_name, bc.symbol as base_currency_symbol,
      tc.name as target_currency_name, tc.symbol as target_currency_symbol
    FROM exchange_rates er
    JOIN currencies bc ON er.base_currency_code = bc.code
    JOIN currencies tc ON er.target_currency_code = tc.code
    ORDER BY er.base_currency_code, er.target_currency_code
    LIMIT ? OFFSET ?`,
    [limit, offset]
  );

  setPaginationHeaders(ctx, total, page, limit);
  ctx.body = { success: true, data: rows };
});

router.get('/:base/:target', authenticate, requireScope('read:rates'), async (ctx) => {
  const db = getPool();
  const [rows] = await db.execute<RowDataPacket[]>(
    'SELECT * FROM exchange_rates WHERE base_currency_code = ? AND target_currency_code = ?',
    [ctx.params.base.toUpperCase(), ctx.params.target.toUpperCase()]
  );

  if (rows.length === 0) {
    ctx.status = 404;
    ctx.body = { success: false, message: 'Exchange rate not found' };
    return;
  }

  ctx.body = { success: true, data: rows[0] };
});

router.post(
  '/',
  authenticate,
  requireAdmin,
  requireScope('write:rates'),
  validateJson(['base_currency_code', 'target_currency_code', 'rate']),
  async (ctx) => {
    const { base_currency_code, target_currency_code, rate } =
      ctx.request.body as {
        base_currency_code: string;
        target_currency_code: string;
        rate: number;
      };

    if (rate <= 0) {
      ctx.status = 400;
      ctx.body = { success: false, message: 'Rate must be a positive number' };
      return;
    }

    if (
      base_currency_code.toUpperCase() === target_currency_code.toUpperCase()
    ) {
      ctx.status = 400;
      ctx.body = {
        success: false,
        message: 'Base and target currencies must be different',
      };
      return;
    }

    const db = getPool();

    const [baseCurrency] = await db.execute<RowDataPacket[]>(
      'SELECT code FROM currencies WHERE code = ?',
      [base_currency_code.toUpperCase()]
    );
    const [targetCurrency] = await db.execute<RowDataPacket[]>(
      'SELECT code FROM currencies WHERE code = ?',
      [target_currency_code.toUpperCase()]
    );

    if (baseCurrency.length === 0 || targetCurrency.length === 0) {
      ctx.status = 400;
      ctx.body = {
        success: false,
        message: 'One or both currencies do not exist',
      };
      return;
    }

    const [result] = await db.execute(
      `INSERT INTO exchange_rates (base_currency_code, target_currency_code, rate)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE rate = VALUES(rate), updated_at = CURRENT_TIMESTAMP`,
      [
        base_currency_code.toUpperCase(),
        target_currency_code.toUpperCase(),
        rate,
      ]
    );

    ctx.status = 201;
    ctx.body = {
      success: true,
      data: {
        base_currency_code: base_currency_code.toUpperCase(),
        target_currency_code: target_currency_code.toUpperCase(),
        rate,
      },
    };
  }
);

router.put(
  '/:id',
  authenticate,
  requireAdmin,
  requireScope('write:rates'),
  validateJson(['rate']),
  async (ctx) => {
    const { rate } = ctx.request.body as { rate: number };

    if (rate <= 0) {
      ctx.status = 400;
      ctx.body = { success: false, message: 'Rate must be a positive number' };
      return;
    }

    const db = getPool();
    const [result] = await db.execute(
      'UPDATE exchange_rates SET rate = ? WHERE id = ?',
      [rate, ctx.params.id]
    );

    if ((result as any).affectedRows === 0) {
      ctx.status = 404;
      ctx.body = { success: false, message: 'Exchange rate not found' };
      return;
    }

    ctx.body = { success: true, message: 'Rate updated successfully' };
  }
);

router.delete(
  '/:id',
  authenticate,
  requireAdmin,
  requireScope('write:rates'),
  requireDeleteConfirmation(),
  async (ctx) => {
    const db = getPool();
    const [result] = await db.execute(
      'DELETE FROM exchange_rates WHERE id = ?',
      [ctx.params.id]
    );

    if ((result as any).affectedRows === 0) {
      ctx.status = 404;
      ctx.body = { success: false, message: 'Exchange rate not found' };
      return;
    }

    ctx.body = { success: true, message: 'Exchange rate deleted' };
  }
);

export default router;

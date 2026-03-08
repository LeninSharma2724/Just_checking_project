import Router from '@koa/router';
import { getPool } from '../db';
import { authenticate, requireScope } from '../middleware/auth';
import { validateJson } from '../middleware/validate';
import { parsePagination, setPaginationHeaders } from '../middleware/data-protection';
import type { RowDataPacket } from 'mysql2';

const router = new Router({ prefix: '/api' });

router.post(
  '/convert',
  authenticate,
  requireScope('write:conversions'),
  validateJson(['from', 'to', 'amount']),
  async (ctx) => {
    const { from, to, amount } = ctx.request.body as {
      from: string;
      to: string;
      amount: number;
    };

    if (amount <= 0) {
      ctx.status = 400;
      ctx.body = { success: false, message: 'Amount must be a positive number' };
      return;
    }

    const db = getPool();
    const fromCode = from.toUpperCase();
    const toCode = to.toUpperCase();

    if (fromCode === toCode) {
      ctx.body = {
        success: true,
        data: { from: fromCode, to: toCode, amount, result: amount, rate: 1 },
      };
      return;
    }

    const [rows] = await db.execute<RowDataPacket[]>(
      'SELECT rate FROM exchange_rates WHERE base_currency_code = ? AND target_currency_code = ?',
      [fromCode, toCode]
    );

    let rate: number;

    if (rows.length > 0) {
      rate = Number(rows[0].rate);
    } else {
      const [reverseRows] = await db.execute<RowDataPacket[]>(
        'SELECT rate FROM exchange_rates WHERE base_currency_code = ? AND target_currency_code = ?',
        [toCode, fromCode]
      );

      if (reverseRows.length === 0) {
        ctx.status = 404;
        ctx.body = {
          success: false,
          message: 'Exchange rate not available for this currency pair',
        };
        return;
      }

      rate = 1 / Number(reverseRows[0].rate);
    }

    const result = Math.round(amount * rate * 10000) / 10000;

    await db.execute(
      'INSERT INTO conversions (user_id, from_currency, to_currency, amount, result, rate_used) VALUES (?, ?, ?, ?, ?, ?)',
      [ctx.state.user.id, fromCode, toCode, amount, result, rate]
    );

    ctx.body = {
      success: true,
      data: { from: fromCode, to: toCode, amount, result, rate },
    };
  }
);

router.get('/conversions', authenticate, requireScope('read:conversions'), async (ctx) => {
  const db = getPool();
  const { page, limit, offset } = parsePagination(ctx);

  const [countResult] = await db.execute<RowDataPacket[]>(
    'SELECT COUNT(*) as total FROM conversions WHERE user_id = ?',
    [ctx.state.user.id]
  );
  const total = countResult[0].total;

  const [rows] = await db.execute<RowDataPacket[]>(
    'SELECT * FROM conversions WHERE user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?',
    [ctx.state.user.id, limit, offset]
  );

  setPaginationHeaders(ctx, total, page, limit);
  ctx.body = { success: true, data: rows };
});

export default router;

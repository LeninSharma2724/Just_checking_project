import type Koa from 'koa';
import { createServer as createViteServer, createLogger } from 'vite';
import { type Server } from 'http';
import viteConfig from '../vite.config';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const viteLogger = createLogger();

export async function setupVite(server: Server, app: Koa) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server, path: '/vite-hmr' },
    allowedHosts: true as const,
  };

  const vite = await createViteServer({
    ...viteConfig,
    configFile: false,
    customLogger: {
      ...viteLogger,
      error: (msg, options) => {
        viteLogger.error(msg, options);
        process.exit(1);
      },
    },
    server: serverOptions,
    appType: 'custom',
  });

  app.use(async (ctx, next) => {
    if (ctx.path.startsWith('/api')) {
      await next();
      return;
    }

    const handled = await new Promise<boolean>((resolve) => {
      ctx.res.on('close', () => resolve(true));

      vite.middlewares(ctx.req, ctx.res, () => {
        resolve(false);
      });
    });

    if (!handled) {
      await next();
    }
  });

  app.use(async (ctx) => {
    if (ctx.path.startsWith('/api')) return;

    try {
      const clientTemplate = path.resolve(
        import.meta.dirname,
        '..',
        'client',
        'index.html'
      );

      let template = await fs.promises.readFile(clientTemplate, 'utf-8');
      template = template.replace(
        `src="/src/main.ts"`,
        `src="/src/main.ts?v=${crypto.randomUUID()}"`
      );
      const page = await vite.transformIndexHtml(ctx.url, template);
      ctx.type = 'html';
      ctx.body = page;
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      throw e;
    }
  });
}

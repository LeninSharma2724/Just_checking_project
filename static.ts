import type Koa from 'koa';
import serve from 'koa-static';
import fs from 'fs';
import path from 'path';

export function serveStatic(app: Koa) {
  const distPath = path.resolve(import.meta.dirname, 'public');
  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`
    );
  }

  app.use(serve(distPath));

  app.use(async (ctx) => {
    if (!ctx.path.startsWith('/api') && !ctx.body) {
      ctx.type = 'html';
      ctx.body = fs.createReadStream(path.resolve(distPath, 'index.html'));
    }
  });
}

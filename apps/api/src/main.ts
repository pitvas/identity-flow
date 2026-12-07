/**
 * Scaffold entry point. Configuration validation, structured logging,
 * security headers and graceful shutdown are added in issue #1.
 */

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { join } from 'node:path';
import { AppModule } from './app/app.module';

const API_PREFIX = 'api';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.setGlobalPrefix(API_PREFIX);

  // In production the API also serves the built Angular app, so the client and
  // the API share one origin (required by SameSite=Strict cookies, ADR-0005).
  const webDistDir = process.env['WEB_DIST_DIR'];
  if (webDistDir) {
    serveSinglePageApp(app, webDistDir);
  }

  const port = Number(process.env['PORT'] ?? 3000);
  await app.listen(port);

  // Set when Nx waits for this server to be ready
  if (process.env['NX_READY_SIGNAL_SOCKET']) {
    try {
      // Function keeps TypeScript and bundlers from rewriting or bundling the import
      const load = new Function('s', 'return import(s)') as (
        s: string,
      ) => Promise<{ emitReadySignal(server: unknown): boolean }>;
      (await load('@nx/js/ready-signal')).emitReadySignal(app.getHttpServer());
    } catch {
      // @nx/js isn't installed
    }
  }
  Logger.log(`Listening on http://localhost:${port}/${API_PREFIX}`);
}

function serveSinglePageApp(app: NestExpressApplication, dir: string) {
  app.useStaticAssets(dir, { index: false });
  const indexHtml = join(dir, 'index.html');
  app.use((req: Request, res: Response, next: NextFunction) => {
    const isApiRoute =
      req.path.startsWith(`/${API_PREFIX}/`) ||
      req.path === `/${API_PREFIX}` ||
      req.path.startsWith('/.well-known/');
    if (req.method === 'GET' && !isApiRoute && req.accepts('html')) {
      res.sendFile(indexHtml);
      return;
    }
    next();
  });
}

void bootstrap();

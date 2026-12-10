import { NestExpressApplication } from '@nestjs/platform-express';
import { AppConfig } from '../config/app-config';
import helmet from 'helmet';
import { LoggerErrorInterceptor } from 'nestjs-pino';
import type { NextFunction, Request, Response } from 'express';
import { join } from 'node:path';

export const API_PREFIX = 'api';

export function configureApp(
  app: NestExpressApplication,
  config: AppConfig,
): void {
  app.use(helmet());
  app.setGlobalPrefix(API_PREFIX, { exclude: ['.well-known/{*path}'] });
  app.useGlobalInterceptors(new LoggerErrorInterceptor());

  if (config.http.webDistDir) {
    serveSinglePageApp(app, config.http.webDistDir);
  }
}

function serveSinglePageApp(app: NestExpressApplication, dir: string): void {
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

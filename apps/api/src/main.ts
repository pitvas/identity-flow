/**
 * API entry point. The configuration is validated before Nest starts, so an
 * invalid environment stops the process with a list of the variables to fix.
 */

import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { join } from 'node:path';
import { AppModule } from './app/app.module';
import {
  type AppConfig,
  InvalidConfigError,
  loadConfig,
} from './config/app-config';
import { Logger, LoggerErrorInterceptor } from 'nestjs-pino';

const API_PREFIX = 'api';

async function bootstrap() {
  const config = loadConfigOrExit();
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule.forRoot(config),
    { bufferLogs: true },
  );
  const logger = app.get(Logger);
  app.setGlobalPrefix(API_PREFIX);
  app.useLogger(logger);
  app.useGlobalInterceptors(new LoggerErrorInterceptor());

  if (config.http.webDistDir) {
    serveSinglePageApp(app, config.http.webDistDir);
  }

  await app.listen(config.http.port);

  // Set when Nx waits for this server to be ready
  // eslint-disable-next-line no-restricted-properties -- Nx tooling signal, not app configuration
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

  logger.log(`Listening on http://localhost:${config.http.port}/${API_PREFIX}`);
}

/**
 * Names every invalid variable and exits with code 1. Values are never
 * printed: they may be secrets, such as the credentials in MONGODB_URI.
 */
function loadConfigOrExit(): AppConfig {
  try {
    return loadConfig();
  } catch (error) {
    if (!(error instanceof InvalidConfigError)) throw error;
    console.error(error.message);
    for (const { variable, message } of error.issues) {
      console.error(`  ${variable}: ${message}`);
    }
    process.exit(1);
  }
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

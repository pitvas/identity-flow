import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app/app.module';
import {
  type AppConfig,
  InvalidConfigError,
  loadConfig,
} from './config/app-config';
import { Logger } from 'nestjs-pino';
import { API_PREFIX, configureApp } from './app/configure-app';

async function bootstrap() {
  const config = loadConfigOrExit();
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule.forRoot(config),
    { bufferLogs: true },
  );
  const logger = app.get(Logger);

  app.useLogger(logger);
  configureApp(app, config);
  app.enableShutdownHooks();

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
void bootstrap();

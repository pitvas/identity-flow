import type { AppConfig } from '../config/app-config';
import { randomUUID } from 'node:crypto';
import type { Options } from 'pino-http';

export function createHttpLoggerOptions(config: AppConfig): Options {
  return {
    level: config.log.level,
    customLogLevel: (req, res, err) =>
      err || res.statusCode >= 500 ? 'error' : 'info',
    genReqId: (req, res) => {
      const incoming = req.headers['x-request-id'];
      const id =
        typeof incoming === 'string' && /^[\w.-]{1,128}$/.test(incoming)
          ? incoming
          : randomUUID();

      res.setHeader('X-Request-Id', id);
      return id;
    },
    serializers: {
      req: (req) => ({
        method: req.method,
        path: req.url.split('?')[0],
      }),
      res: (res) => ({
        statusCode: res.statusCode,
      }),
    },
    customProps: (req) => ({ requestId: req.id }),
    redact: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
    ],
    transport: config.log.pretty
      ? {
          target: 'pino-pretty',
          options: {
            colorize: true,
            singleLine: true,
            translateTime: 'HH:MM:ss',
          },
        }
      : undefined,
  };
}

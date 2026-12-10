import {
  Body,
  Controller,
  Get,
  Post,
  Res,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Response } from 'express';
import { LoggerModule } from 'nestjs-pino';
import { Writable } from 'node:stream';
import request from 'supertest';
import { configureApp } from '../app/configure-app';
import { parseConfig } from '../config/app-config';
import { createHttpLoggerOptions } from './http-logger-options';

// Production turns pretty printing off, so the logger writes JSON lines to our stream.
const CONFIG = parseConfig({
  NODE_ENV: 'production',
  MONGODB_URI: 'mongodb://unused:27017/identity-flow',
});

const INFO = 30;
const ERROR = 50;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

interface RequestLogLine {
  level: number;
  requestId: string;
  req: { method: string; path: string };
  res: { statusCode: number };
  responseTime: number;
  err?: { message: string };
}

@Controller('echo')
class EchoController {
  @Get()
  get() {
    return { ok: true };
  }

  @Post()
  post(@Body() body: Record<string, unknown>) {
    return { fields: Object.keys(body) };
  }

  @Get('session')
  session(@Res({ passthrough: true }) res: Response) {
    res.cookie('refresh', 'SECRET-NEW-REFRESH-TOKEN', { httpOnly: true });
    return { ok: true };
  }

  @Get('invalid')
  invalid() {
    throw new UnprocessableEntityException();
  }

  @Get('boom')
  boom() {
    throw new Error('kaboom');
  }
}

describe('HTTP request logging', () => {
  const rawLines: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, done) {
      rawLines.push(...String(chunk).split('\n').filter(Boolean));
      done();
    },
  });
  let app: NestExpressApplication;

  const server = () => app.getHttpServer();
  const allLogs = () => rawLines.join('\n');

  /** Waits until exactly `count` request lines are written, then returns them. */
  async function requestLines(count: number): Promise<RequestLogLine[]> {
    const parse = () =>
      rawLines
        .map((line) => JSON.parse(line) as Partial<RequestLogLine>)
        .filter((line): line is RequestLogLine => line.res !== undefined);
    await vi.waitFor(() => expect(parse()).toHaveLength(count));
    return parse();
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        LoggerModule.forRoot({
          pinoHttp: [createHttpLoggerOptions(CONFIG), stream],
        }),
      ],
      controllers: [EchoController],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({
      logger: false,
    });
    configureApp(app, CONFIG);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => {
    rawLines.length = 0;
  });

  it('writes one JSON line per request with requestId, method, path, status and duration', async () => {
    const response = await request(server()).get('/api/echo');

    const [line] = await requestLines(1);
    expect(line).toMatchObject({
      level: INFO,
      requestId: response.headers['x-request-id'],
      req: { method: 'GET', path: '/api/echo' },
      res: { statusCode: 200 },
      responseTime: expect.any(Number),
    });
  });

  it('reuses an incoming x-request-id and echoes it in the response', async () => {
    const response = await request(server())
      .get('/api/echo')
      .set('x-request-id', 'trace-42.a_b');

    expect(response.headers['x-request-id']).toBe('trace-42.a_b');
    const [line] = await requestLines(1);
    expect(line.requestId).toBe('trace-42.a_b');
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['longer than 128 characters', 'a'.repeat(129)],
    ['made of unsafe characters', '"}, "forged": "x'],
  ])(
    'generates a request id when the header is %s',
    async (_case, incoming) => {
      const call = request(server()).get('/api/echo');
      if (incoming !== undefined) call.set('x-request-id', incoming);
      const response = await call;

      const id = response.headers['x-request-id'];
      expect(id).toMatch(UUID);
      const [line] = await requestLines(1);
      expect(line.requestId).toBe(id);
    },
  );

  it('redacts the authorization, cookie and set-cookie headers', async () => {
    const response = await request(server())
      .get('/api/echo/session')
      .set('authorization', 'Bearer SECRET-ACCESS-TOKEN')
      .set('cookie', 'refresh=SECRET-REFRESH-TOKEN');

    expect(response.headers['set-cookie']).toBeDefined();
    await requestLines(1);
    expect(allLogs()).not.toContain('SECRET-ACCESS-TOKEN');
    expect(allLogs()).not.toContain('SECRET-REFRESH-TOKEN');
    expect(allLogs()).not.toContain('SECRET-NEW-REFRESH-TOKEN');
  });

  it('never logs the request body or the query string', async () => {
    await request(server())
      .post('/api/echo?token=SECRET-QUERY')
      .send({ password: 'SECRET-PASSWORD' });

    const [line] = await requestLines(1);
    expect(line.req).toEqual({ method: 'POST', path: '/api/echo' });
    expect(allLogs()).not.toContain('SECRET-QUERY');
    expect(allLogs()).not.toContain('SECRET-PASSWORD');
  });

  it('logs a client error at info level', async () => {
    await request(server()).get('/api/echo/invalid').expect(422);

    const [line] = await requestLines(1);
    expect(line).toMatchObject({ level: INFO, res: { statusCode: 422 } });
  });

  it('logs a server error at error level with the error', async () => {
    await request(server()).get('/api/echo/boom').expect(500);

    const [line] = await requestLines(1);
    expect(line).toMatchObject({
      level: ERROR,
      res: { statusCode: 500 },
      err: { message: 'kaboom' },
    });
  });
});

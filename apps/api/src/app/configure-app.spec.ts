import { Controller, Get } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { parseConfig } from '../config/app-config';
import { configureApp } from './configure-app';

@Controller('ping')
class PingController {
  @Get()
  ping() {
    return { ok: true };
  }
}

@Controller('.well-known')
class WellKnownController {
  @Get('test')
  test() {
    return { ok: true };
  }
}

const INDEX_HTML = '<!doctype html><title>identity-flow-spa</title>';

/** Builds a small app without MongoDB and configures it like main.ts does. */
async function createApp(
  env: Record<string, string> = {},
): Promise<NestExpressApplication> {
  const config = parseConfig({
    MONGODB_URI: 'mongodb://unused:27017/identity-flow',
    ...env,
  });
  const moduleRef = await Test.createTestingModule({
    controllers: [PingController, WellKnownController],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    logger: false,
  });
  configureApp(app, config);
  await app.init();
  return app;
}

describe('configureApp', () => {
  describe('without a web build', () => {
    let app: NestExpressApplication;
    const server = () => app.getHttpServer();

    beforeAll(async () => {
      app = await createApp();
    });

    afterAll(async () => {
      await app?.close();
    });

    it.each([
      ['a successful', '/api/ping', 200],
      ['a not found', '/api/missing', 404],
    ])(
      'sets helmet security headers on %s response',
      async (_case, path, status) => {
        const response = await request(server()).get(path).expect(status);

        expect(response.headers['content-security-policy']).toContain(
          "default-src 'self'",
        );
        expect(response.headers['x-content-type-options']).toBe('nosniff');
        expect(response.headers['x-powered-by']).toBeUndefined();
      },
    );

    it('serves HTTP routes under the /api prefix', async () => {
      await request(server()).get('/api/ping').expect(200, { ok: true });
      await request(server()).get('/ping').expect(404);
    });

    it('serves /.well-known/* without the /api prefix', async () => {
      await request(server())
        .get('/.well-known/test')
        .expect(200, { ok: true });
      await request(server()).get('/api/.well-known/test').expect(404);
    });
  });

  describe('with a web build', () => {
    let app: NestExpressApplication;
    let webDistDir: string;
    const server = () => app.getHttpServer();

    beforeAll(async () => {
      webDistDir = await mkdtemp(join(tmpdir(), 'identity-flow-web-'));
      await writeFile(join(webDistDir, 'index.html'), INDEX_HTML);
      app = await createApp({ WEB_DIST_DIR: webDistDir });
    });

    afterAll(async () => {
      await app?.close();
      await rm(webDistDir, { recursive: true, force: true });
    });

    it('serves index.html with security headers for a client route', async () => {
      const response = await request(server())
        .get('/flows/123')
        .set('accept', 'text/html')
        .expect(200)
        .expect('content-type', /html/);

      expect(response.text).toBe(INDEX_HTML);
      expect(response.headers['content-security-policy']).toBeDefined();
    });

    it('keeps a JSON 404 for an unknown API route', async () => {
      const response = await request(server())
        .get('/api/unknown')
        .set('accept', 'text/html')
        .expect(404)
        .expect('content-type', /json/);

      expect(response.text).not.toContain('identity-flow-spa');
    });

    it('does not serve index.html for /.well-known/*', async () => {
      const response = await request(server())
        .get('/.well-known/unknown')
        .set('accept', 'text/html')
        .expect(404);

      expect(response.text).not.toContain('identity-flow-spa');
    });
  });
});

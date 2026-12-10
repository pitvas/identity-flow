import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  MongoDBContainer,
  type StartedMongoDBContainer,
} from '@testcontainers/mongodb';
import request from 'supertest';
import { AppModule } from '../app/app.module';
import { configureApp } from '../app/configure-app';
import { parseConfig } from '../config/app-config';

// Same image as docker-compose.yml, so the test runs against production's MongoDB (ADR-0011).
const MONGO_IMAGE = 'mongo:8.0';

describe('GET /api/health', () => {
  let mongo: StartedMongoDBContainer;
  let mongoStopped = false;
  let app: NestExpressApplication;

  beforeAll(async () => {
    mongo = await new MongoDBContainer(MONGO_IMAGE).start();
    // The container is a single-node replica set that advertises its internal
    // host name, so connect directly, as .env.example does.
    const config = parseConfig({
      MONGODB_URI: `${mongo.getConnectionString()}/identity-flow?directConnection=true`,
      // The expected 503 is logged at error level; keep the test output quiet.
      LOG_LEVEL: 'silent',
    });

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.forRoot(config)],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({
      logger: false,
    });
    configureApp(app, config);
    await app.init();
  }, 120_000);

  afterAll(async () => {
    await app?.close();
    if (!mongoStopped) await mongo?.stop();
  });

  describe('when MongoDB is reachable', () => {
    it('returns 200 with mongodb up', async () => {
      const response = await request(app.getHttpServer()).get('/api/health');

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        status: 'ok',
        info: { mongodb: { status: 'up' } },
      });
    });
  });

  describe('when MongoDB becomes unreachable', () => {
    beforeAll(async () => {
      await mongo.stop();
      mongoStopped = true;
    }, 30_000);

    it('returns 503 with mongodb down', async () => {
      const response = await request(app.getHttpServer()).get('/api/health');

      expect(response.status).toBe(503);
      expect(response.body).toMatchObject({
        status: 'error',
        error: { mongodb: { status: 'down' } },
      });
    });
  });
});

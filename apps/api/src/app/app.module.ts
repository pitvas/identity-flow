import { DynamicModule, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { APP_CONFIG, type AppConfig } from '../config/app-config';
import { AppConfigModule } from '../config/app-config.module';
import { HealthModule } from '../health/health.module';
import { LoggerModule } from 'nestjs-pino';
import { createHttpLoggerOptions } from '../logging/http-logger-options';

@Module({
  imports: [
    MongooseModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        uri: config.mongodb.uri,
        serverSelectionTimeoutMS: 5_000,
      }),
    }),
    HealthModule,
    LoggerModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        pinoHttp: createHttpLoggerOptions(config),
      }),
    }),
  ],
  controllers: [],
  providers: [],
})
export class AppModule {
  static forRoot(config: AppConfig): DynamicModule {
    return { module: AppModule, imports: [AppConfigModule.forRoot(config)] };
  }
}

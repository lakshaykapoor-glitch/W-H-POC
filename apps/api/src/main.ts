import './load-env';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { generateRequestId } from './common/request-id';
import { APP_CONFIG } from './config/config.module';
import { type AppConfig } from './config/env';

async function bootstrap(): Promise<void> {
  const adapter = new FastifyAdapter({
    genReqId: generateRequestId,
    requestIdHeader: false,
    trustProxy: true,
    // JSON bodies stay small; file uploads use streaming multipart (added in M1).
    bodyLimit: 1024 * 1024,
  });

  const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter, {
    bufferLogs: true,
  });
  app.useLogger(app.get(Logger));
  app.enableShutdownHooks();

  const config = app.get<AppConfig>(APP_CONFIG);
  await configureApp(app, config);
  await app.listen({ port: config.port, host: '0.0.0.0' });
}

void bootstrap();

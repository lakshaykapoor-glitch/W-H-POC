import multipart from '@fastify/multipart';
import { RequestMethod } from '@nestjs/common';
import { type NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { MAX_UPLOAD_BYTES } from '@wh/contracts';
import { REQUEST_ID_HEADER } from './common/request-id';
import { type AppConfig } from './config/env';

/**
 * HTTP-level setup shared by main.ts and the integration tests, so tests exercise exactly
 * the production configuration (prefix, CORS, request IDs, OpenAPI).
 */
export async function configureApp(app: NestFastifyApplication, config: AppConfig): Promise<void> {
  // Uploads: one file per request; the stream stops at the size limit (marked as truncated).
  await app.register(multipart, { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 5 } });

  app.setGlobalPrefix('api/v1', {
    exclude: [
      { path: 'health/live', method: RequestMethod.GET },
      { path: 'health/ready', method: RequestMethod.GET },
    ],
  });

  app.enableCors({
    origin: config.corsOrigins,
    credentials: false,
    exposedHeaders: ['X-Request-Id', 'ETag', 'Location', 'Retry-After'],
  });

  // Echo the request ID so users and support can correlate a response with the logs.
  app
    .getHttpAdapter()
    .getInstance()
    .addHook('onSend', async (request, reply) => {
      void reply.header(REQUEST_ID_HEADER, request.id);
    });

  if (config.swaggerEnabled) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Sales Insight Studio API')
        .setDescription('See API_DOCUMENTATION.md. Contract source of truth: packages/contracts.')
        .setVersion('v1')
        .addBearerAuth()
        .build(),
    );
    SwaggerModule.setup('api/docs', app, document);
  }
}

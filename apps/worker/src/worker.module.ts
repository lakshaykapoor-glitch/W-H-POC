import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { DocEngineClient } from './clients/doc-engine.client';
import { WORKER_CONFIG, type WorkerConfig, loadWorkerConfig } from './config';
import { HeartbeatProcessor } from './processors/heartbeat.processor';
import { QueueProvider } from './queue.provider';

const config = loadWorkerConfig();

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: config.logLevel,
        transport:
          config.nodeEnv === 'development'
            ? { target: 'pino-pretty', options: { singleLine: true, translateTime: 'HH:MM:ss.l' } }
            : undefined,
      },
    }),
  ],
  providers: [
    { provide: WORKER_CONFIG, useValue: config satisfies WorkerConfig },
    QueueProvider,
    DocEngineClient,
    HeartbeatProcessor,
  ],
})
export class WorkerModule {}

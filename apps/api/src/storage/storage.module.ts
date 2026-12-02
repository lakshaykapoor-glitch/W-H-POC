import { Global, Module } from '@nestjs/common';
import { type StorageService, createStorage } from '@wh/storage';
import { APP_CONFIG } from '../config/config.module';
import { type AppConfig } from '../config/env';

/** Injection token for the configured StorageService (local folder or Azure Blob). */
export const STORAGE = Symbol('STORAGE');

@Global()
@Module({
  providers: [
    {
      provide: STORAGE,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig): Promise<StorageService> => createStorage(config.storage),
    },
  ],
  exports: [STORAGE],
})
export class StorageModule {}

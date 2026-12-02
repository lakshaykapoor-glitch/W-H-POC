import { AzureBlobStorage } from './azure-blob-storage';
import { LocalFsStorage } from './local-fs-storage';
import { STORAGE_AREAS, type StorageService } from './storage';

export * from './storage';
export { LocalFsStorage } from './local-fs-storage';
export { AzureBlobStorage, type AzureBlobStorageOptions } from './azure-blob-storage';

export type StorageConfig =
  | { driver: 'local'; localRoot: string }
  | { driver: 'azure-blob'; connectionString: string; containerPrefix: string };

/** Builds the configured driver and prepares its containers/folders. */
export async function createStorage(config: StorageConfig): Promise<StorageService> {
  if (config.driver === 'local') {
    const storage = new LocalFsStorage(config.localRoot);
    await storage.ping();
    return storage;
  }
  const storage = new AzureBlobStorage({
    connectionString: config.connectionString,
    containerPrefix: config.containerPrefix,
  });
  await storage.ensureContainers(STORAGE_AREAS);
  return storage;
}

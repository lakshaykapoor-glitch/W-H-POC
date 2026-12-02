import {
  BlobSASPermissions,
  BlobServiceClient,
  type ContainerClient,
  RestError,
  StorageSharedKeyCredential,
  generateBlobSASQueryParameters,
} from '@azure/storage-blob';
import { Readable } from 'node:stream';
import {
  IMMUTABLE_AREAS,
  type PutOptions,
  type SignedUrlOptions,
  type StorageArea,
  StorageError,
  type StorageService,
  type StoredObject,
  assertValidKey,
} from './storage';

export interface AzureBlobStorageOptions {
  /**
   * Connection string (Azurite locally). In cloud environments prefer managed identity;
   * that variant is added when the hosting decision is final (IMPLEMENTATION_PLAN D-6).
   */
  connectionString: string;
  /** Prefix for container names, e.g. `wh` → `wh-originals`. Lowercase letters, digits, `-`. */
  containerPrefix: string;
}

/** Azure Blob Storage driver. Each storage area is a container `<prefix>-<area>`. */
export class AzureBlobStorage implements StorageService {
  readonly driver = 'azure-blob';
  private readonly service: BlobServiceClient;
  private readonly credential: StorageSharedKeyCredential | undefined;

  constructor(private readonly options: AzureBlobStorageOptions) {
    this.service = BlobServiceClient.fromConnectionString(options.connectionString);
    const cred = this.service.credential;
    this.credential = cred instanceof StorageSharedKeyCredential ? cred : undefined;
  }

  private container(area: StorageArea): ContainerClient {
    return this.service.getContainerClient(`${this.options.containerPrefix}-${area}`);
  }

  /** Creates all containers if missing. Called once at startup. */
  async ensureContainers(areas: readonly StorageArea[]): Promise<void> {
    for (const area of areas) {
      await this.container(area).createIfNotExists();
    }
  }

  async put(
    area: StorageArea,
    key: string,
    body: Readable | Buffer,
    options: PutOptions,
  ): Promise<StoredObject> {
    assertValidKey(key);
    const blob = this.container(area).getBlockBlobClient(key);
    // In immutable areas never overwrite: the upload fails if the blob already exists.
    const conditions = IMMUTABLE_AREAS.has(area) ? { ifNoneMatch: '*' } : undefined;
    const headers = { blobContentType: options.contentType };
    try {
      if (Buffer.isBuffer(body)) {
        await blob.uploadData(body, {
          blobHTTPHeaders: headers,
          metadata: options.metadata,
          conditions,
        });
      } else {
        await blob.uploadStream(body, undefined, undefined, {
          blobHTTPHeaders: headers,
          metadata: options.metadata,
          conditions,
        });
      }
    } catch (error) {
      if (error instanceof RestError && (error.statusCode === 409 || error.statusCode === 412)) {
        throw new StorageError(
          `Object already exists in immutable area ${area}: ${key}`,
          'ALREADY_EXISTS',
        );
      }
      throw error;
    }
    const props = await blob.getProperties();
    return { area, key, sizeBytes: props.contentLength ?? 0 };
  }

  async get(area: StorageArea, key: string): Promise<Readable> {
    assertValidKey(key);
    try {
      const response = await this.container(area).getBlobClient(key).download();
      const stream = response.readableStreamBody;
      if (!stream) throw new StorageError(`Empty body for ${area}/${key}`, 'UNAVAILABLE');
      return Readable.from(stream as AsyncIterable<Buffer>);
    } catch (error) {
      if (error instanceof RestError && error.statusCode === 404) {
        throw new StorageError(`Object not found: ${area}/${key}`, 'NOT_FOUND');
      }
      throw error;
    }
  }

  async exists(area: StorageArea, key: string): Promise<boolean> {
    assertValidKey(key);
    return this.container(area).getBlobClient(key).exists();
  }

  async delete(area: StorageArea, key: string): Promise<void> {
    assertValidKey(key);
    await this.container(area).getBlobClient(key).deleteIfExists();
  }

  async getSignedReadUrl(
    area: StorageArea,
    key: string,
    options: SignedUrlOptions = {},
  ): Promise<string> {
    assertValidKey(key);
    if (!this.credential) {
      throw new StorageError(
        'Signed URLs need a shared-key credential in this configuration',
        'UNAVAILABLE',
      );
    }
    const blob = this.container(area).getBlobClient(key);
    const expiresOn = new Date(Date.now() + (options.expiresInSeconds ?? 300) * 1000);
    const sas = generateBlobSASQueryParameters(
      {
        containerName: blob.containerName,
        blobName: blob.name,
        permissions: BlobSASPermissions.parse('r'),
        expiresOn,
        contentDisposition: options.downloadName
          ? `attachment; filename="${options.downloadName.replace(/"/g, '')}"`
          : undefined,
      },
      this.credential,
    ).toString();
    return `${blob.url}?${sas}`;
  }

  async ping(): Promise<void> {
    await this.service.getProperties();
  }
}

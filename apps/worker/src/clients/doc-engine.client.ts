import { Inject, Injectable } from '@nestjs/common';
import { WORKER_CONFIG, type WorkerConfig } from '../config';

/**
 * Internal HTTP client for the Python document engine. Every call carries the service token;
 * the engine is reachable only on the private network (ARCHITECTURE §18.3).
 */
@Injectable()
export class DocEngineClient {
  constructor(@Inject(WORKER_CONFIG) private readonly config: WorkerConfig) {}

  async health(): Promise<{ status: string; version: string }> {
    const response = await fetch(new URL('/health', this.config.docEngine.url), {
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok)
      throw new Error(`Document engine health check failed with HTTP ${response.status}`);
    return (await response.json()) as { status: string; version: string };
  }

  /** Authenticated POST used by the job processors from M1 onwards. */
  async post<TResponse>(path: string, body: unknown, timeoutMs = 120_000): Promise<TResponse> {
    const response = await fetch(new URL(path, this.config.docEngine.url), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-service-token': this.config.docEngine.serviceToken,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok)
      throw new Error(`Document engine ${path} failed with HTTP ${response.status}`);
    return (await response.json()) as TResponse;
  }
}

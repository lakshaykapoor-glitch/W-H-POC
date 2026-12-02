import { Inject, Injectable } from '@nestjs/common';
import { WORKER_CONFIG, type WorkerConfig } from '../config';

/** A problem returned by the document engine (same RFC 9457 shape as the API). */
export class DocEngineError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly detail: string,
  ) {
    super(`${code}: ${detail}`);
    this.name = 'DocEngineError';
  }

  /** The file itself is the problem (encrypted, corrupt, too large): retrying won't help. */
  get isFileProblem(): boolean {
    return ['FILE_ENCRYPTED', 'FILE_CORRUPT', 'LIMIT_EXCEEDED'].includes(this.code);
  }
}

export interface ExtractResult {
  engineVersion: string;
  rawLayerKey: string;
  flags: Record<string, unknown>;
  workbookSummary: Record<string, unknown> & { sheetCount: number; formulaCount: number };
  sheets: {
    index: number;
    name: string;
    visibility: string;
    usedRange: string | null;
    stats: Record<string, unknown>;
  }[];
  regions: {
    sheetIndex: number;
    range: string;
    layout: string;
    confidence: string | null;
    structure: Record<string, unknown>;
  }[];
  issues: {
    ruleId: string;
    severity: string;
    location: { sheet: string; cell?: string; range?: string };
    related: string[];
    message: string;
    details: Record<string, unknown>;
  }[];
}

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

  extractWorkbook(input: {
    fileVersionId: string;
    sourceKey: string;
    outputKeyPrefix: string;
  }): Promise<ExtractResult> {
    return this.post<ExtractResult>('/v1/excel/extract', {
      fileVersionId: input.fileVersionId,
      source: { area: 'originals', key: input.sourceKey },
      outputKeyPrefix: input.outputKeyPrefix,
    });
  }

  private async post<TResponse>(
    path: string,
    body: unknown,
    timeoutMs = 120_000,
  ): Promise<TResponse> {
    const response = await fetch(new URL(path, this.config.docEngine.url), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-service-token': this.config.docEngine.serviceToken,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      const problem = (await response.json().catch(() => null)) as {
        code?: string;
        detail?: string;
        title?: string;
      } | null;
      throw new DocEngineError(
        response.status,
        problem?.code ?? 'ENGINE_ERROR',
        problem?.detail ?? problem?.title ?? `HTTP ${response.status}`,
      );
    }
    return (await response.json()) as TResponse;
  }
}

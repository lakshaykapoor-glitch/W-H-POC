/**
 * Queue registry (ARCHITECTURE §17.1). Business queues are listed now so names stay stable;
 * their handlers are implemented in later milestones.
 */
export interface QueueDefinition {
  name: string;
  /** Seconds before a running job is considered stuck and retried. */
  expireInSeconds: number;
  retryLimit: number;
  retryBackoff: boolean;
}

export const QUEUES = {
  systemHeartbeat: {
    name: 'system.heartbeat',
    expireInSeconds: 60,
    retryLimit: 0,
    retryBackoff: false,
  },
  ingest: { name: 'ingest', expireInSeconds: 300, retryLimit: 3, retryBackoff: true },
  aiMapping: { name: 'ai.mapping', expireInSeconds: 120, retryLimit: 2, retryBackoff: true },
  deckCompose: { name: 'deck.compose', expireInSeconds: 300, retryLimit: 1, retryBackoff: false },
  aiEdit: { name: 'ai.edit', expireInSeconds: 60, retryLimit: 1, retryBackoff: false },
  export: { name: 'export', expireInSeconds: 120, retryLimit: 2, retryBackoff: true },
  preview: { name: 'preview', expireInSeconds: 120, retryLimit: 2, retryBackoff: true },
  maintenance: { name: 'maintenance', expireInSeconds: 1800, retryLimit: 3, retryBackoff: true },
} as const satisfies Record<string, QueueDefinition>;

export type QueueKey = keyof typeof QUEUES;

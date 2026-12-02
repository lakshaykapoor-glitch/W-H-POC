import { type JobEvent, jobEventSchema } from '@wh/contracts';

export interface SseMessage {
  id?: string;
  event: string;
  data: string;
}

/**
 * Incremental parser for a text/event-stream body. Feed it chunks; it returns the complete
 * messages so far and keeps the unfinished remainder. Comment lines (": heartbeat") are skipped.
 */
export function createSseParser() {
  let buffer = '';
  return (chunk: string): SseMessage[] => {
    buffer += chunk.replace(/\r\n/g, '\n');
    const messages: SseMessage[] = [];
    let boundary = buffer.indexOf('\n\n');
    while (boundary !== -1) {
      const block = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const message: SseMessage = { event: 'message', data: '' };
      const data: string[] = [];
      for (const line of block.split('\n')) {
        if (!line || line.startsWith(':')) continue;
        const colon = line.indexOf(':');
        const field = colon === -1 ? line : line.slice(0, colon);
        const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '');
        if (field === 'id') message.id = value;
        else if (field === 'event') message.event = value;
        else if (field === 'data') data.push(value);
      }
      message.data = data.join('\n');
      if (data.length > 0) messages.push(message);
      boundary = buffer.indexOf('\n\n');
    }
    return messages;
  };
}

export interface FollowJobOptions {
  baseUrl: string;
  getAccessToken: () => Promise<string | null>;
  jobId: string;
  onEvent: (event: JobEvent) => void;
  signal: AbortSignal;
}

const MAX_RECONNECTS = 5;

/**
 * Follows `GET /jobs/{id}/events` until the job completes or fails. EventSource cannot send the
 * bearer token, so the stream is read with fetch(); after a dropped connection it resumes from
 * the last event it saw (Last-Event-ID), so no step is shown twice or missed.
 */
export async function followJob(options: FollowJobOptions): Promise<JobEvent | null> {
  let lastEventId: string | undefined;
  let last: JobEvent | null = null;

  for (let attempt = 0; attempt <= MAX_RECONNECTS; attempt += 1) {
    if (options.signal.aborted) return last;
    try {
      const token = await options.getAccessToken();
      const headers: Record<string, string> = { accept: 'text/event-stream' };
      if (token) headers.authorization = `Bearer ${token}`;
      if (lastEventId) headers['last-event-id'] = lastEventId;
      const response = await fetch(`${options.baseUrl}/jobs/${options.jobId}/events`, {
        headers,
        signal: options.signal,
      });
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);

      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      const parse = createSseParser();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        for (const message of parse(value)) {
          if (message.id) lastEventId = message.id;
          const parsed = jobEventSchema.safeParse(JSON.parse(message.data));
          if (!parsed.success) continue;
          last = parsed.data;
          options.onEvent(parsed.data);
          if (message.event === 'completed' || message.event === 'failed') {
            await reader.cancel();
            return last;
          }
        }
      }
    } catch (error) {
      if (options.signal.aborted) return last;
      if (attempt === MAX_RECONNECTS) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000 * (attempt + 1)));
  }
  return last;
}

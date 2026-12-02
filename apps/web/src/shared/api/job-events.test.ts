import { describe, expect, it } from 'vitest';
import { createSseParser } from './job-events';

describe('createSseParser', () => {
  it('parses messages split across chunks and skips heartbeats', () => {
    const parse = createSseParser();
    expect(parse(': heartbeat\n\nid: 1\nevent: progress\nda')).toEqual([]);
    expect(parse('ta: {"a":1}\n\nid: 2\nevent: completed\ndata: {"b":2}\n\n')).toEqual([
      { id: '1', event: 'progress', data: '{"a":1}' },
      { id: '2', event: 'completed', data: '{"b":2}' },
    ]);
  });

  it('handles CRLF line endings and multi-line data', () => {
    const parse = createSseParser();
    expect(parse('data: one\r\ndata: two\r\n\r\n')).toEqual([
      { event: 'message', data: 'one\ntwo' },
    ]);
  });
});

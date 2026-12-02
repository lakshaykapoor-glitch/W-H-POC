import { NotFoundException } from '@nestjs/common';
import { problemSchema } from '@wh/contracts';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AppError } from './app-error';
import { toProblem } from './problem-details.filter';

describe('toProblem', () => {
  it('maps AppError to its code and status', () => {
    const problem = toProblem(
      AppError.conflict('Changed since you loaded it', { currentVersionNo: 5 }),
      '/x',
    );
    expect(problem).toMatchObject({ status: 409, code: 'VERSION_CONFLICT', instance: '/x' });
    expect(problem.context).toEqual({ currentVersionNo: 5 });
    expect(problemSchema.safeParse(problem).success).toBe(true);
  });

  it('maps zod errors to VALIDATION_FAILED with field paths', () => {
    const result = z.object({ name: z.string().min(1) }).safeParse({ name: '' });
    const problem = toProblem(result.success ? null : result.error);
    expect(problem.status).toBe(422);
    expect(problem.errors?.[0]?.path).toBe('name');
  });

  it('maps Nest HTTP exceptions by status', () => {
    expect(toProblem(new NotFoundException()).code).toBe('NOT_FOUND');
  });

  it('hides internals of unexpected errors', () => {
    const problem = toProblem(new Error('connection string postgres://secret'));
    expect(problem.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(problem)).not.toContain('secret');
    expect(problem.errorId).toMatch(/^err_/);
  });
});

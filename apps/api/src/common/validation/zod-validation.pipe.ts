import { type PipeTransform } from '@nestjs/common';
import { type z } from 'zod';
import { AppError } from '../errors/app-error';

/**
 * Validates a request body, query or parameter against a schema from `@wh/contracts`.
 * Usage: `@Body(new ZodValidationPipe(createProjectSchema)) body: CreateProject`.
 * Unknown fields are rejected when the schema is strict (contracts use `.strict()` for requests).
 */
export class ZodValidationPipe<T extends z.ZodType> implements PipeTransform<unknown, z.infer<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.infer<T> {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw AppError.validation(
        result.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          code: issue.code,
          message: issue.message,
        })),
      );
    }
    return result.data;
  }
}

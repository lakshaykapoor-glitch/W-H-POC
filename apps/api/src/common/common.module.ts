import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { ProjectAccessService } from './access/project-access.service';
import { AuditService } from './audit/audit.service';
import { IdempotencyInterceptor } from './idempotency/idempotency.interceptor';

/** Cross-cutting services used by every feature module. */
@Global()
@Module({
  providers: [
    ProjectAccessService,
    AuditService,
    { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
  ],
  exports: [ProjectAccessService, AuditService],
})
export class CommonModule {}

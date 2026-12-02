import { Injectable } from '@nestjs/common';
import { type Prisma, newId } from '@wh/db';
import { PrismaService } from '../../database/prisma.service';

export interface AuditEntry {
  organizationId: string;
  projectId?: string | null;
  actorId: string | null;
  actorType?: 'user' | 'system' | 'ai';
  action: string;
  targetType: string;
  targetId: string;
  /** IDs and metadata only — never business values (DATABASE_SCHEMA §4.8). */
  details?: Prisma.InputJsonObject;
  requestId?: string;
}

/** Append-only business audit trail (ARCHITECTURE §19). */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** Pass a transaction client to record the event atomically with the change it describes. */
  async record(entry: AuditEntry, tx: Prisma.TransactionClient = this.prisma): Promise<void> {
    await tx.auditEvent.create({
      data: {
        id: newId('audit'),
        organizationId: entry.organizationId,
        projectId: entry.projectId ?? null,
        actorType: entry.actorType ?? 'user',
        actorId: entry.actorId,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        details: entry.details ?? {},
        requestId: entry.requestId ?? null,
      },
    });
  }
}

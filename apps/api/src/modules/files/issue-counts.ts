import { type PrismaClient } from '@wh/db';
import { EMPTY_COUNTS, type IssueCounts } from './file-version.mapper';

/** Findings per file version: totals by severity, and warnings/blocking still undecided. */
export async function countIssues(
  prisma: Pick<PrismaClient, 'validationIssue'>,
  fileVersionIds: string[],
): Promise<Map<string, IssueCounts>> {
  const result = new Map<string, IssueCounts>();
  if (fileVersionIds.length === 0) return result;
  const groups = await prisma.validationIssue.groupBy({
    by: ['fileVersionId', 'severity', 'status'],
    where: { fileVersionId: { in: fileVersionIds } },
    _count: { _all: true },
  });
  for (const g of groups) {
    const counts = result.get(g.fileVersionId) ?? { ...EMPTY_COUNTS };
    const n = g._count._all;
    if (g.severity === 'blocking') counts.blocking += n;
    if (g.severity === 'warning') counts.warning += n;
    if (g.severity === 'info') counts.info += n;
    if (g.status === 'open' && g.severity !== 'info') counts.open += n;
    result.set(g.fileVersionId, counts);
  }
  return result;
}

/**
 * M1 API against a real PostgreSQL database: projects, uploads, workbook preview, findings and
 * decisions, access rules and idempotency. Storage is the local driver in a temp folder and the
 * job queue is a stub (the worker is tested separately), so only the database is required.
 *
 * Runs when TEST_DATABASE_URL is set (CI's database job; locally see README "Tests"). The
 * database must be a throw-away one with all migrations applied: the suite refuses database
 * names without "test" or "ci" so it can never write into development data.
 */
import 'reflect-metadata';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import {
  fileVersionSchema,
  issueSchema,
  issuesResponseSchema,
  problemSchema,
  projectSchema,
  uploadResponseSchema,
} from '@wh/contracts';
import { PrismaClient, newId } from '@wh/db';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const DATABASE_URL = process.env.TEST_DATABASE_URL;
const databaseName = DATABASE_URL ? new URL(DATABASE_URL).pathname.slice(1) : '';
if (DATABASE_URL && !/test|ci/i.test(databaseName)) {
  throw new Error(`Refusing to run against "${databaseName}": use a throw-away test database.`);
}

const TENANT = '00000000-0000-0000-0000-0000000000a1';
const DEV_OID = '00000000-0000-0000-0000-0000000000a2';
const OTHER_OID = '00000000-0000-0000-0000-0000000000a3';
const storageRoot = mkdtempSync(join(tmpdir(), 'wh-api-m1-'));
const WORKBOOK = readFileSync(
  join(__dirname, '../../../test-data/synthetic/SYNTHETIC_machine_comparison_v1.xlsx'),
);

Object.assign(process.env, {
  NODE_ENV: 'test',
  LOG_LEVEL: 'fatal',
  DATABASE_URL,
  AUTH_MODE: 'dev',
  DEV_TENANT_ID: TENANT,
  DEV_USER_OID: DEV_OID,
  DEV_USER_EMAIL: 'm1.test@example.com',
  DEV_USER_NAME: 'M1 Test User',
  DEV_USER_ROLES: 'SalesRep',
  STORAGE_DRIVER: 'local',
  STORAGE_LOCAL_ROOT: storageRoot,
  SWAGGER_ENABLED: 'false',
});

/** multipart/form-data body; form fields must come before the file. */
function multipart(fields: Record<string, string>, file?: { name: string; body: Buffer }) {
  const boundary = `----m1test${Date.now()}`;
  const parts: Buffer[] = [];
  for (const [name, value] of Object.entries(fields)) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
      ),
    );
  }
  if (file) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${file.name}"\r\n` +
          'Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\r\n\r\n',
      ),
      file.body,
      Buffer.from('\r\n'),
    );
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`));
  return {
    payload: Buffer.concat(parts),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

describe.skipIf(!DATABASE_URL)('M1 API with a database', () => {
  let app: NestFastifyApplication;
  let db: PrismaClient;
  let storage: { put: (...args: never[]) => Promise<unknown> };
  const enqueued: { queue: string; data: unknown; options: unknown }[] = [];

  const auth = { authorization: 'Bearer dev' };
  const key = () => ({ 'idempotency-key': crypto.randomUUID() });
  const json = { 'content-type': 'application/json' };

  async function createProject(name: string) {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/projects',
      headers: { ...auth, ...key(), ...json },
      payload: { name, customerLabel: 'Synthetic customer' },
    });
    expect(response.statusCode).toBe(201);
    return projectSchema.parse(response.json());
  }

  async function upload(projectId: string, fields: Record<string, string> = {}, body = WORKBOOK) {
    const form = multipart(fields, { name: 'SYNTHETIC.xlsx', body });
    return app.inject({
      method: 'POST',
      url: `/api/v1/projects/${projectId}/files`,
      headers: { ...auth, ...key(), 'content-type': form.contentType },
      payload: form.payload,
    });
  }

  /** Stores what the worker would store after extraction (one sheet, one table, three findings). */
  async function simulateExtraction(fileVersionId: string) {
    const rawLayerKey = `${fileVersionId}/raw-test.json.gz`;
    const layer = {
      engineVersion: 'test',
      fileVersionId,
      sheets: [
        {
          index: 0,
          name: 'Machine Comparison',
          merges: ['A1:C1'],
          hiddenRows: [4],
          hiddenCols: [],
          cells: [
            { ref: 'A1', row: 1, col: 1, type: 'text', value: 'Synthetic' },
            { ref: 'B2', row: 2, col: 2, type: 'number', value: '600', numberFormat: '#,##0' },
            { ref: 'C3', row: 3, col: 3, type: 'text', value: '60' },
          ],
        },
      ],
    };
    await storage.put(
      'derived' as never,
      rawLayerKey as never,
      gzipSync(JSON.stringify(layer)) as never,
      {
        contentType: 'application/gzip',
      } as never,
    );
    const sheetId = newId('worksheet');
    await db.worksheet.create({
      data: {
        id: sheetId,
        fileVersionId,
        sheetIndex: 0,
        name: 'Machine Comparison',
        visibility: 'visible',
        usedRange: 'A1:C4',
        stats: {},
      },
    });
    const regionId = newId('region');
    await db.region.create({
      data: {
        id: regionId,
        worksheetId: sheetId,
        fileVersionId,
        range: 'A2:C4',
        layout: 'matrix_entities_in_columns',
        confidence: 'high',
        structure: {},
      },
    });
    const issue = (ruleId: string, severity: string, cell: string, details: object = {}) => ({
      id: newId('issue'),
      fileVersionId,
      ruleId,
      severity,
      location: { sheet: 'Machine Comparison', cell },
      related: [],
      message: `${ruleId} test finding`,
      details,
    });
    const issues = [
      issue('V-V02', 'warning', 'C3', { interpretation: '60' }),
      issue('V-S08', 'blocking', 'A1'),
      issue('V-V04', 'info', 'B2'),
    ];
    await db.validationIssue.createMany({ data: issues });
    await db.fileVersion.update({
      where: { id: fileVersionId },
      data: { status: 'extracted', rawLayerKey, engineVersion: 'test', extractedAt: new Date() },
    });
    return { sheetId, regionId, warningId: issues[0]!.id, blockingId: issues[1]!.id };
  }

  beforeAll(async () => {
    db = new PrismaClient({ datasourceUrl: DATABASE_URL });
    await db.organization.upsert({
      where: { entraTenantId: TENANT },
      update: {},
      create: { id: newId('organization'), name: 'M1 test organisation', entraTenantId: TENANT },
    });

    const { AppModule } = await import('../src/app.module');
    const { configureApp } = await import('../src/app.setup');
    const { APP_CONFIG } = await import('../src/config/config.module');
    const { JobsService } = await import('../src/jobs/jobs.service');
    const { STORAGE } = await import('../src/storage/storage.module');
    const { generateRequestId } = await import('../src/common/request-id');

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(JobsService)
      .useValue({
        ping: async () => undefined,
        enqueue: async (queue: string, data: unknown, options: unknown) => {
          enqueued.push({ queue, data, options });
          return crypto.randomUUID();
        },
      })
      .compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter({ genReqId: generateRequestId, requestIdHeader: false }),
    );
    await configureApp(app, app.get(APP_CONFIG));
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    storage = app.get(STORAGE);
  });

  afterAll(async () => {
    await app?.close();
    await db?.$disconnect();
    rmSync(storageRoot, { recursive: true, force: true });
  });

  describe('projects', () => {
    it('requires an Idempotency-Key to create', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/projects',
        headers: { ...auth, ...json },
        payload: { name: 'No key' },
      });
      expect(response.statusCode).toBe(428);
    });

    it('creates once per key, replays the same response, and refuses a reused key', async () => {
      const headers = { ...auth, ...key(), ...json };
      const first = await app.inject({
        method: 'POST',
        url: '/api/v1/projects',
        headers,
        payload: { name: 'Idempotent opportunity' },
      });
      const again = await app.inject({
        method: 'POST',
        url: '/api/v1/projects',
        headers,
        payload: { name: 'Idempotent opportunity' },
      });
      expect(first.statusCode).toBe(201);
      expect(again.statusCode).toBe(201);
      expect(again.json().id).toBe(first.json().id);

      const reused = await app.inject({
        method: 'POST',
        url: '/api/v1/projects',
        headers,
        payload: { name: 'Different body' },
      });
      expect(reused.statusCode).toBe(422);
      expect(problemSchema.parse(reused.json()).code).toBe('IDEMPOTENCY_KEY_REUSED');
    });

    it('rejects unknown fields', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/v1/projects',
        headers: { ...auth, ...key(), ...json },
        payload: { name: 'x', budget: 1 },
      });
      expect(response.statusCode).toBe(422);
    });

    it('makes the creator the owner and audits it', async () => {
      const project = await createProject('Owner check');
      expect(project.myRole).toBe('owner');
      const audit = await db.auditEvent.findFirst({
        where: { projectId: project.id, action: 'project.created' },
      });
      expect(audit).not.toBeNull();
      const list = await app.inject({ method: 'GET', url: '/api/v1/projects', headers: auth });
      expect(list.json().items.map((p: { id: string }) => p.id)).toContain(project.id);
    });

    it("answers 404 for someone else's opportunity", async () => {
      const organization = await db.organization.findUniqueOrThrow({
        where: { entraTenantId: TENANT },
      });
      const other = await db.appUser.upsert({
        where: { entraObjectId: OTHER_OID },
        update: {},
        create: {
          id: newId('user'),
          organizationId: organization.id,
          entraObjectId: OTHER_OID,
          email: 'other@example.com',
          displayName: 'Other User',
          platformRoles: ['SalesRep'],
        },
      });
      const projectId = newId('project');
      await db.project.create({
        data: {
          id: projectId,
          organizationId: organization.id,
          name: 'Private',
          createdBy: other.id,
        },
      });
      await db.projectMember.create({
        data: { projectId, userId: other.id, role: 'owner', addedBy: other.id },
      });

      const read = await app.inject({
        method: 'GET',
        url: `/api/v1/projects/${projectId}`,
        headers: auth,
      });
      expect(read.statusCode).toBe(404);
      const files = await upload(projectId);
      expect(files.statusCode).toBe(404);
    });
  });

  describe('uploads', () => {
    it('stores the file, creates a queued job and enqueues it once', async () => {
      const project = await createProject('Upload');
      const response = await upload(project.id);
      expect(response.statusCode).toBe(202);
      const body = uploadResponseSchema.parse(response.json());
      expect(body.job).toMatchObject({ type: 'ingest', status: 'queued' });
      expect(body.fileVersion).toMatchObject({
        versionNo: 1,
        status: 'uploaded',
        sizeBytes: WORKBOOK.length,
      });
      expect(response.headers.location).toBe(`/api/v1/jobs/${body.job.id}`);
      expect(enqueued.at(-1)).toMatchObject({
        queue: 'ingest',
        data: { jobId: body.job.id, fileVersionId: body.fileVersion.id },
        options: { singletonKey: body.fileVersion.id },
      });

      const job = await app.inject({
        method: 'GET',
        url: `/api/v1/jobs/${body.job.id}`,
        headers: auth,
      });
      expect(job.json().status).toBe('queued');
    });

    it('refuses a duplicate unless asked, pointing at the existing copy', async () => {
      const project = await createProject('Duplicates');
      const first = uploadResponseSchema.parse((await upload(project.id)).json());
      const duplicate = await upload(project.id);
      expect(duplicate.statusCode).toBe(409);
      const problem = problemSchema.parse(duplicate.json());
      expect(problem.code).toBe('DUPLICATE_FILE');
      expect(problem.context?.existingFileVersionId).toBe(first.fileVersion.id);

      const anyway = await upload(project.id, { allowDuplicate: 'true' });
      expect(anyway.statusCode).toBe(202);
    });

    it('adds a new version to an existing source file', async () => {
      const project = await createProject('Versions');
      const first = uploadResponseSchema.parse((await upload(project.id)).json());
      const second = await upload(project.id, {
        sourceFileId: first.fileVersion.sourceFileId,
        allowDuplicate: 'true',
      });
      expect(second.statusCode).toBe(202);
      expect(uploadResponseSchema.parse(second.json()).fileVersion.versionNo).toBe(2);
    });

    it('rejects files that are not workbooks', async () => {
      const project = await createProject('Wrong files');
      const text = multipart({}, { name: 'notes.txt', body: Buffer.from('hello') });
      const wrongType = await app.inject({
        method: 'POST',
        url: `/api/v1/projects/${project.id}/files`,
        headers: { ...auth, ...key(), 'content-type': text.contentType },
        payload: text.payload,
      });
      expect(wrongType.statusCode).toBe(415);

      const fake = await upload(project.id, {}, Buffer.from('not a zip file at all'));
      expect(fake.statusCode).toBe(415);
    });
  });

  describe('workbook preview and decisions', () => {
    it('returns 409 for cells while the file is still processing', async () => {
      const project = await createProject('Not ready');
      const { fileVersion } = uploadResponseSchema.parse((await upload(project.id)).json());
      const sheetId = newId('worksheet');
      await db.worksheet.create({
        data: {
          id: sheetId,
          fileVersionId: fileVersion.id,
          sheetIndex: 0,
          name: 'S',
          visibility: 'visible',
          usedRange: 'A1:A1',
          stats: {},
        },
      });
      const cells = await app.inject({
        method: 'GET',
        url: `/api/v1/file-versions/${fileVersion.id}/sheets/${sheetId}/cells?range=A1:A1`,
        headers: auth,
      });
      expect(cells.statusCode).toBe(409);
    });

    it('serves sheets, cells, tables and findings of an extracted file', async () => {
      const project = await createProject('Preview');
      const { fileVersion } = uploadResponseSchema.parse((await upload(project.id)).json());
      const { sheetId, regionId } = await simulateExtraction(fileVersion.id);
      const base = `/api/v1/file-versions/${fileVersion.id}`;

      const version = fileVersionSchema.parse(
        (await app.inject({ method: 'GET', url: base, headers: auth })).json(),
      );
      expect(version.issueCounts).toEqual({ blocking: 1, warning: 1, info: 1, open: 2 });

      const sheets = (
        await app.inject({ method: 'GET', url: `${base}/sheets`, headers: auth })
      ).json();
      expect(sheets).toHaveLength(1);

      const cells = await app.inject({
        method: 'GET',
        url: `${base}/sheets/${sheetId}/cells?range=A1:B2`,
        headers: auth,
      });
      expect(cells.statusCode).toBe(200);
      expect(cells.json().cells.map((c: { ref: string }) => c.ref)).toEqual(['A1', 'B2']);
      expect(cells.json().cells[1].value).toBe('600'); // decimal string, as stored
      expect(cells.json().merges).toEqual(['A1:C1']);

      const tooBig = await app.inject({
        method: 'GET',
        url: `${base}/sheets/${sheetId}/cells?range=A1:ZZ9999`,
        headers: auth,
      });
      expect(tooBig.statusCode).toBe(422);

      const regions = (
        await app.inject({ method: 'GET', url: `${base}/regions`, headers: auth })
      ).json();
      expect(regions[0]).toMatchObject({
        id: regionId,
        sheetName: 'Machine Comparison',
        selected: true,
      });
      const toggled = await app.inject({
        method: 'PATCH',
        url: `/api/v1/regions/${regionId}`,
        headers: { ...auth, ...json },
        payload: { selected: false },
      });
      expect(toggled.json()).toMatchObject({ selected: false, revision: 2 });

      const issues = issuesResponseSchema.parse(
        (await app.inject({ method: 'GET', url: `${base}/issues`, headers: auth })).json(),
      );
      expect(issues.items).toHaveLength(3);
      const warnings = issuesResponseSchema.parse(
        (
          await app.inject({ method: 'GET', url: `${base}/issues?severity=warning`, headers: auth })
        ).json(),
      );
      expect(warnings.items.map((i) => i.ruleId)).toEqual(['V-V02']);
    });

    it('records decisions with their rules and audits them', async () => {
      const project = await createProject('Decisions');
      const { fileVersion } = uploadResponseSchema.parse((await upload(project.id)).json());
      const { warningId, blockingId } = await simulateExtraction(fileVersion.id);
      const decide = (issueId: string, payload: object) =>
        app.inject({
          method: 'POST',
          url: `/api/v1/issues/${issueId}/decision`,
          headers: { ...auth, ...key(), ...json },
          payload,
        });

      expect((await decide(blockingId, { action: 'acknowledge' })).statusCode).toBe(422);
      expect((await decide(warningId, { action: 'confirm_interpretation' })).statusCode).toBe(422);

      const confirmed = await decide(warningId, {
        action: 'confirm_interpretation',
        value: { type: 'number', number: '60' },
        note: 'Checked with the customer',
      });
      expect(confirmed.statusCode).toBe(200);
      expect(issueSchema.parse(confirmed.json())).toMatchObject({
        status: 'resolved',
        decision: { action: 'confirm_interpretation', value: { type: 'number', number: '60' } },
      });

      const excluded = await decide(blockingId, { action: 'exclude' });
      expect(excluded.json().status).toBe('resolved');

      const version = fileVersionSchema.parse(
        (
          await app.inject({
            method: 'GET',
            url: `/api/v1/file-versions/${fileVersion.id}`,
            headers: auth,
          })
        ).json(),
      );
      expect(version.issueCounts.open).toBe(0);
      expect(
        await db.auditEvent.count({ where: { projectId: project.id, action: 'issue.decided' } }),
      ).toBe(2);
    });
  });
});

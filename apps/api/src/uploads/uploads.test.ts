import { randomUUID } from 'node:crypto';
import { maxUploadBytes, uploadSchema } from '@tender/contract';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startTestApp, type TestApp } from '../testing/test-app.js';
import { pdf, TestVisitor } from '../testing/test-visitor.js';

describe('/api/uploads', () => {
  let testApp: TestApp;
  let visitor: TestVisitor;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    visitor = await TestVisitor.start(testApp.url);
  });

  afterAll(() => testApp.app.close());

  it('keeps a PDF for seven days', async () => {
    const response = await visitor.upload(pdf('Prüfung የጨረታ.pdf', 100));

    expect(response.status).toBe(201);
    const upload = uploadSchema.parse(await response.json());
    expect(upload).toMatchObject({ fileName: 'Prüfung የጨረታ.pdf', byteSize: 100 });
    expect(Date.parse(upload.expiresAt) - Date.parse(upload.createdAt)).toBe(7 * 86_400_000);
    expect(await visitor.listUploads()).toEqual([upload]);
  });

  it('accepts a file of exactly the largest size', async () => {
    expect((await visitor.upload(pdf('big.pdf', maxUploadBytes))).status).toBe(201);
  });

  it('refuses a file that is too large', async () => {
    expect((await visitor.upload(pdf('big.pdf', maxUploadBytes + 1))).status).toBe(413);
  });

  it('refuses a file that only has the name of a PDF', async () => {
    expect((await visitor.upload(new File(['hello'], 'fake.pdf'))).status).toBe(415);
  });

  it('refuses a request without a file', async () => {
    expect((await visitor.request('uploads', { method: 'POST' })).status).toBe(415);
  });

  it('keeps two files, even when many arrive together', async () => {
    const responses = await Promise.all(Array.from({ length: 6 }, () => visitor.upload(pdf())));

    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([201, 201, 409, 409, 409, 409]);
    expect(await visitor.listUploads()).toHaveLength(2);
  });

  it('removes a file and makes room for a new one', async () => {
    await visitor.upload(pdf());
    const { id } = uploadSchema.parse(await (await visitor.upload(pdf())).json());

    expect((await visitor.request(`uploads/${id}`, { method: 'DELETE' })).status).toBe(204);
    expect((await visitor.upload(pdf())).status).toBe(201);
  });

  it('answers not found for a file that does not exist', async () => {
    const response = await visitor.request(`uploads/${randomUUID()}`, { method: 'DELETE' });

    expect(response.status).toBe(404);
  });

  it('keeps the files of two visitors apart', async () => {
    const other = await TestVisitor.start(testApp.url);
    const { id } = uploadSchema.parse(await (await visitor.upload(pdf())).json());

    expect(await other.listUploads()).toEqual([]);
    expect((await other.request(`uploads/${id}`, { method: 'DELETE' })).status).toBe(404);
    expect(await visitor.listUploads()).toHaveLength(1);
  });

  it('asks for a visit first', async () => {
    expect((await fetch(`${testApp.url}/api/uploads`)).status).toBe(401);
  });
});

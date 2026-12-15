import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

// In Docker the server serves the built client (CLIENT_DIR). The config is read when app.js is
// imported, so these tests import a fresh app with a folder that holds only an index.html.
const INDEX = '<!doctype html><title>QUOTA · Mountain Hut</title>';
let clientDir;
let app;

beforeAll(async () => {
  clientDir = await mkdtemp(join(tmpdir(), 'quota-client-'));
  await writeFile(join(clientDir, 'index.html'), INDEX);
  vi.stubEnv('CLIENT_DIR', clientDir);
  vi.resetModules();
  ({ app } = await import('../../src/app.js'));
});

afterAll(async () => {
  vi.unstubAllEnvs();
  vi.resetModules();
  await rm(clientDir, { recursive: true, force: true });
});

describe('the built client (issue #284)', () => {
  // A page of the client, opened from a link or reloaded: the client draws it.
  it('answers 200 with index.html for a page of the client', async () => {
    for (const path of ['/', '/book', '/hikes', '/hikes/active', '/reservations/new', '/login']) {
      const response = await request(app).get(path);

      expect(response.status, path).toBe(200);
      expect(response.text, path).toBe(INDEX);
    }
  });

  it('ignores the case and a final slash, as the router of the client does', async () => {
    expect((await request(app).get('/Hikes/')).status).toBe(200);
  });

  // The router of the client decodes the address: /%68ikes is My hikes, so it is a page here too.
  it('decodes the address as the router of the client does', async () => {
    expect((await request(app).get('/%68ikes')).status).toBe(200);
    expect((await request(app).get('/hikes%2Factive')).status).toBe(404);
  });

  // A wrong encoding is no page for the router: Page not found with 404, not an error of the server.
  it('answers 404 with index.html for an address with a wrong encoding', async () => {
    for (const path of ['/%', '/hikes/%E0%A4%A']) {
      const response = await request(app).get(path);

      expect(response.status, path).toBe(404);
      expect(response.text, path).toBe(INDEX);
    }
  });

  // Any other address: index.html all the same, so the client draws "Page not found", but 404.
  it('answers 404 with index.html for an address that is not a page', async () => {
    for (const path of ['/hikes/999', '/hike', '/bookings/12', '/hikes/999?from=email']) {
      const response = await request(app).get(path);

      expect(response.status, path).toBe(404);
      expect(response.headers['content-type'], path).toMatch(/text\/html/);
      expect(response.text, path).toBe(INDEX);
    }
  });

  // The API keeps its own answer: JSON, never the page.
  it('still answers an unknown path under /api with the JSON 404', async () => {
    const response = await request(app).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'NotFoundError', message: 'Resource not found' });
  });
});

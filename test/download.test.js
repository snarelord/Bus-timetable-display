import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ensureFeed } from '../src/gtfs/download.js';

// The smallest valid zip: just an end-of-central-directory record.
const EMPTY_ZIP = Buffer.concat([Buffer.from('PK\x05\x06', 'latin1'), Buffer.alloc(18)]);

// Fake BODS: a local server whose behaviour each test chooses.
async function withServer(handler, run) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const dir = await mkdtemp(path.join(os.tmpdir(), 'gtfs-dl-'));
  try {
    await run({ url: `http://127.0.0.1:${server.address().port}/`, dir });
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await rm(dir, { recursive: true, force: true });
  }
}

const opts = (url, dir) => ({ region: 'test', dir, maxAgeMs: 60_000, url, stallMs: 300 });

test('a complete download is kept, and a fresh copy is not downloaded again', async () => {
  let requests = 0;
  await withServer(
    (_req, res) => (requests++, res.end(EMPTY_ZIP)),
    async ({ url, dir }) => {
      const file = await ensureFeed(opts(url, dir));
      assert.deepEqual(await readdir(dir), ['test.zip']);
      assert.equal(await ensureFeed(opts(url, dir)), file);
      assert.equal(requests, 1);
    },
  );
});

test('a connection closed partway through is rejected with a clear message, leaving nothing behind', async () => {
  await withServer(
    (_req, res) => res.end(Buffer.from(`PK\x03\x04${'x'.repeat(5000)}`, 'latin1')),
    async ({ url, dir }) => {
      await assert.rejects(ensureFeed(opts(url, dir)), /ended early/);
      assert.deepEqual(await readdir(dir), []);
    },
  );
});

test('a stalled download is aborted after the stall timeout', async () => {
  await withServer(
    (_req, res) => res.writeHead(200, { 'content-type': 'application/zip' }).write('PK\x03\x04'), // never ends
    async ({ url, dir }) => {
      await assert.rejects(ensureFeed(opts(url, dir)), /stalled/);
      assert.deepEqual(await readdir(dir), []);
    },
  );
});

test('an HTTP error is reported', async () => {
  await withServer(
    (_req, res) => res.writeHead(503).end('busy'),
    async ({ url, dir }) => {
      await assert.rejects(ensureFeed(opts(url, dir)), /HTTP 503/);
    },
  );
});

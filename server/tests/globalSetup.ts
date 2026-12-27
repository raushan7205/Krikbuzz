import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startLocalPostgres, type LocalPostgresHandle } from '../src/database/localPostgres.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(__dirname, '..');
const testPgDir = path.resolve(serverDir, '../.pgdata-test');

let handle: LocalPostgresHandle | null = null;

export async function setup() {
  if (fs.existsSync(testPgDir)) {
    fs.rmSync(testPgDir, { recursive: true, force: true });
  }
  handle = await startLocalPostgres(5433, 'krikbuzz_test', testPgDir, true);
  process.env.DATABASE_URL = handle.connectionString;

  execSync('npx prisma migrate deploy', {
    cwd: serverDir,
    stdio: 'pipe',
    env: {
      ...process.env,
      DATABASE_URL: handle.connectionString,
    },
  });
}

export async function teardown() {
  if (handle) {
    await handle.stop();
    handle = null;
  }
  await new Promise((r) => setTimeout(r, 300));
  if (fs.existsSync(testPgDir)) {
    fs.rmSync(testPgDir, { recursive: true, force: true });
  }
}

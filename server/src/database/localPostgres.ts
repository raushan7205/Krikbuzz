import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultDataDir = path.resolve(__dirname, '../../../.pgdata');

export interface LocalPostgresHandle {
  stop: () => Promise<void>;
  connectionString: string;
}

export async function startLocalPostgres(
  port = 5432,
  dbName = 'krikbuzz_live',
  dataDir = defaultDataDir,
  quiet = false
): Promise<LocalPostgresHandle> {
  const { default: EmbeddedPostgres } = await import('embedded-postgres');

  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: 'postgres',
    password: 'postgres',
    port,
    persistent: true,
    ...(quiet ? { onLog: () => {}, onError: () => {} } : {}),
  });

  const pgVersionFile = path.join(dataDir, 'PG_VERSION');
  if (!fs.existsSync(pgVersionFile)) {
    await pg.initialise();
  }

  await pg.start();

  try {
    await pg.createDatabase(dbName);
  } catch {
    // Database may already exist on persistent dataDir
  }

  const connectionString = `postgresql://postgres:postgres@localhost:${port}/${dbName}?schema=public`;
  return {
    connectionString,
    stop: async () => {
      const internalProc = (pg as unknown as { process?: { pid?: number; kill: (sig?: string) => boolean } })
        .process;
      await Promise.race([
        pg.stop().catch(() => {}),
        new Promise<void>((resolve) => setTimeout(resolve, 2500)),
      ]);
      if (internalProc?.pid) {
        try {
          process.kill(internalProc.pid);
        } catch {
          // Process already terminated
        }
      }
    },
  };
}

const isDirect =
  process.argv[1]?.endsWith('localPostgres.ts') || process.argv[1]?.endsWith('localPostgres.js');
if (isDirect) {
  (async () => {
    const port = Number(process.env.PG_PORT ?? 5432);
    console.log(`Starting local PostgreSQL on port ${port}...`);
    const handle = await startLocalPostgres(port);
    console.log(`Local PostgreSQL ready: ${handle.connectionString}`);

    const shutdown = async () => {
      console.log('Stopping local PostgreSQL...');
      await handle.stop();
      process.exit(0);
    };
    process.on('SIGINT', () => void shutdown());
    process.on('SIGTERM', () => void shutdown());
  })().catch((err) => {
    console.error('Failed to start local PostgreSQL:', err);
    process.exit(1);
  });
}

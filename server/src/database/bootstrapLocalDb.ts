import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startLocalPostgres } from './localPostgres.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(__dirname, '../..');
const migrationsDir = path.join(serverDir, 'prisma', 'migrations');

async function main() {
  const handle = await startLocalPostgres(5432, 'krikbuzz_live');
  console.log('Embedded Postgres started:', handle.connectionString);

  try {
    const hasMigrations =
      fs.existsSync(migrationsDir) &&
      fs.readdirSync(migrationsDir).some((entry) =>
        fs.statSync(path.join(migrationsDir, entry)).isDirectory()
      );

    const envVars = {
      ...process.env,
      DATABASE_URL: handle.connectionString,
    };

    if (!hasMigrations) {
      console.log('Creating initial Prisma migration...');
      execSync('npx prisma migrate dev --name init --skip-seed', {
        cwd: serverDir,
        stdio: 'inherit',
        env: envVars,
      });
    } else {
      console.log('Deploying Prisma migrations...');
      execSync('npx prisma migrate deploy', {
        cwd: serverDir,
        stdio: 'inherit',
        env: envVars,
      });
    }

    console.log('Seeding database...');
    execSync('npx tsx prisma/seed.ts', {
      cwd: serverDir,
      stdio: 'inherit',
      env: envVars,
    });
    console.log('Database seeded successfully.');
  } finally {
    await handle.stop();
    console.log('Embedded Postgres stopped cleanly.');
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('Bootstrap DB failed:', err);
  process.exit(1);
});

import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV ?? 'development';

export const env = {
  nodeEnv,
  isProd: nodeEnv === 'production',
  isTest: nodeEnv === 'test',
  port: Number(process.env.PORT ?? 5000),
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  databaseUrl:
    process.env.DATABASE_URL ??
    'postgresql://postgres:postgres@localhost:5432/krikbuzz_live?schema=public',
  useEmbeddedPostgres: process.env.USE_EMBEDDED_POSTGRES === 'true',
  jwtSecret:
    process.env.JWT_SECRET ??
    (nodeEnv === 'production'
      ? (() => {
          throw new Error('JWT_SECRET must be set in production');
        })()
      : 'krikbuzz-live-dev-secret-change-in-prod'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  adminName: process.env.ADMIN_NAME ?? 'Match Admin',
  adminEmail: process.env.ADMIN_EMAIL ?? 'admin@krikbuzz.live',
  adminPassword: process.env.ADMIN_PASSWORD ?? 'AdminPassword123!',
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
  geminiModel: process.env.GEMINI_MODEL ?? 'gemini-2.5-flash',
  aiTimeoutMs: Number(process.env.AI_TIMEOUT_MS ?? 6000),
  aiMaxConcurrency: Number(process.env.AI_MAX_CONCURRENCY ?? 4),
  redisUrl: process.env.REDIS_URL?.trim() || '',
  simulatorIntervalMs: Number(process.env.SIMULATOR_INTERVAL_MS ?? 2500),
  simulatorEnabled: process.env.SIMULATOR_ENABLED !== 'false',
};

import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import type { LocalPostgresHandle } from './database/localPostgres.js';
import { disconnectPrisma, prisma } from './database/prisma.js';
import {
  closeRedis,
  initRedis,
  subscribeMatchBroadcasts,
} from './services/redisService.js';
import { demoSimulator } from './simulator/demoSimulator.js';
import { logger } from './utils/logger.js';
import { wsHub, type MatchWsEvent } from './websocket/wsHub.js';

async function bootstrap() {
  let localPgHandle: LocalPostgresHandle | null = null;

  if (env.useEmbeddedPostgres) {
    logger.info('USE_EMBEDDED_POSTGRES=true: starting embedded PostgreSQL...');
    const { startLocalPostgres } = await import('./database/localPostgres.js');
    localPgHandle = await startLocalPostgres();
    process.env.DATABASE_URL = localPgHandle.connectionString;
  }

  await prisma.$connect();
  await initRedis();
  await subscribeMatchBroadcasts((matchId, event) => {
    wsHub.broadcast(matchId, event as MatchWsEvent);
  });

  const app = createApp();
  const server = http.createServer(app);
  wsHub.attach(server);

  await new Promise<void>((resolve) => {
    server.listen(env.port, () => {
      logger.info(`Krikbuzz Live server listening on http://localhost:${env.port}`);
      resolve();
    });
  });

  if (env.simulatorEnabled) {
    demoSimulator.start();
  }

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`Received ${signal}, shutting down gracefully...`);

    demoSimulator.stop();
    await wsHub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeRedis();
    await disconnectPrisma();
    if (localPgHandle) {
      await localPgHandle.stop();
    }
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error('Fatal server startup error', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});

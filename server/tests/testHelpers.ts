import { seedDatabase } from '../prisma/seed.js';
import { prisma } from '../src/database/prisma.js';
import { clearMemoryRateLimits } from '../src/services/redisService.js';

export async function setupTestDatabase(): Promise<void> {
  await prisma.$connect();
  await resetTestDatabase();
}

export async function resetTestDatabase(): Promise<void> {
  // Let any pending setImmediate commentary tasks settle before wiping rows
  await new Promise((r) => setTimeout(r, 40));
  clearMemoryRateLimits();
  await prisma.outboxEvent.deleteMany();
  await prisma.inningsSummary.deleteMany();
  await prisma.chatMessage.deleteMany();
  await prisma.prediction.deleteMany();
  await prisma.ball.deleteMany();
  await prisma.match.deleteMany();
  await prisma.player.deleteMany();
  await prisma.user.deleteMany();
  await seedDatabase(prisma);
}

export async function teardownTestDatabase(): Promise<void> {
  await new Promise((r) => setTimeout(r, 40));
  await prisma.$disconnect().catch(() => {});
}

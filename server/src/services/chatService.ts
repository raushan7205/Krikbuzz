import { moderateChatMessage } from '../ai/moderationService.js';
import { prisma } from '../database/prisma.js';
import {
  NotFoundError,
  TooManyRequestsError,
  UnprocessableEntityError,
} from '../utils/errors.js';
import { wsHub } from '../websocket/wsHub.js';
import { checkSlidingWindowRateLimit, publishMatchBroadcast } from './redisService.js';

const CHAT_RATE_LIMIT = 5;
const CHAT_RATE_WINDOW_MS = 10_000;

function sanitizeChatText(input: string): string {
  return input
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[<>]/g, '')
    .trim();
}

export async function postChatMessage(input: {
  userId: string;
  userName: string;
  matchId: string;
  text: string;
}) {
  const match = await prisma.match.findUnique({
    where: { id: input.matchId },
    select: { id: true },
  });
  if (!match) {
    throw new NotFoundError(`Match "${input.matchId}" not found`);
  }

  const sanitized = sanitizeChatText(input.text);
  if (!sanitized) {
    throw new UnprocessableEntityError('Message cannot be empty');
  }

  // Sliding window rate limit: 5 messages per user per 10 seconds
  const rl = await checkSlidingWindowRateLimit(
    `chat:${input.userId}`,
    CHAT_RATE_LIMIT,
    CHAT_RATE_WINDOW_MS
  );
  if (!rl.allowed) {
    throw new TooManyRequestsError(
      'Rate limit exceeded: max 5 messages every 10 seconds.'
    );
  }

  // AI-based moderation before persisting or broadcasting
  const mod = await moderateChatMessage(sanitized);
  if (!mod.allowed) {
    throw new UnprocessableEntityError(
      mod.reason || 'Message rejected by chat moderation.'
    );
  }

  const created = await prisma.chatMessage.create({
    data: {
      userId: input.userId,
      matchId: input.matchId,
      text: sanitized,
    },
    include: {
      user: { select: { id: true, name: true } },
    },
  });

  const formatted = {
    id: created.id,
    matchId: created.matchId,
    userId: created.userId,
    userName: created.user.name,
    text: created.text,
    createdAt: created.createdAt.toISOString(),
  };

  const event = {
    type: 'chat' as const,
    matchId: input.matchId,
    message: formatted,
  };

  wsHub.broadcast(input.matchId, event);
  void publishMatchBroadcast(input.matchId, event);

  return formatted;
}

export async function getChatHistory(matchId: string, limit = 50) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });
  if (!match) {
    throw new NotFoundError(`Match "${matchId}" not found`);
  }

  const rows = await prisma.chatMessage.findMany({
    where: { matchId },
    orderBy: { createdAt: 'desc' },
    take: Math.min(100, Math.max(1, limit)),
    include: {
      user: { select: { id: true, name: true } },
    },
  });

  return rows.reverse().map((m) => ({
    id: m.id,
    matchId: m.matchId,
    userId: m.userId,
    userName: m.user.name,
    text: m.text,
    createdAt: m.createdAt.toISOString(),
  }));
}

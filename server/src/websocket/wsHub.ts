import crypto from 'node:crypto';
import type { IncomingMessage, Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { prisma } from '../database/prisma.js';
import { logger } from '../utils/logger.js';

export interface BallBroadcastPayload {
  type: 'ball';
  seq: number;
  matchId: string;
  cycle?: number;
  innings: number;
  over: number;
  ball: number;
  batsman: string;
  nonStriker?: string | null;
  bowler: string;
  batterRuns: number;
  extras: number;
  totalRuns: number;
  wickets: number;
  isLegal: boolean;
  deliveryType: string;
  commentary: string | null;
  matchScore?: {
    totalRuns: number;
    totalWickets: number;
    legalBalls: number;
    overs: string;
    runRate: number;
    currentInnings: number;
    battingTeam: string;
    bowlingTeam: string;
    targetRuns: number | null;
    status: string;
  };
}

export type MatchWsEvent =
  | BallBroadcastPayload
  | {
      type: 'commentary';
      seq: number;
      matchId: string;
      commentary: string;
      isAiGenerated: boolean;
    }
  | {
      type: 'chat';
      matchId: string;
      message: {
        id: string;
        matchId: string;
        userId: string;
        userName: string;
        text: string;
        createdAt: string;
      };
    }
  | {
      type: 'leaderboard';
      matchId: string;
      over: number;
      innings: number;
    }
  | {
      type: 'innings_summary';
      matchId: string;
      innings: number;
      summary: unknown;
    };

interface ClientSession {
  id: string;
  ws: WebSocket;
  matchId: string;
  mode: 'replaying' | 'live';
  queue: BallBroadcastPayload[];
  deferredEvents: MatchWsEvent[];
  lastSentSeq: number;
  isAlive: boolean;
}

const MAX_REPLAY_QUEUE = 500;
const MAX_WS_BUFFERED_BYTES = 2 * 1024 * 1024; // 2MB backpressure threshold

class MatchWebSocketHub {
  private wss: WebSocketServer | null = null;
  private clientsByMatch = new Map<string, Set<ClientSession>>();
  private heartbeatTimer: NodeJS.Timeout | null = null;

  attach(server: HttpServer): void {
    if (this.wss) return;

    this.wss = new WebSocketServer({
      server,
      path: '/ws',
      maxPayload: 64 * 1024,
    });

    this.wss.on('connection', (ws, req) => {
      void this.handleConnection(ws, req);
    });

    this.heartbeatTimer = setInterval(() => {
      for (const clients of this.clientsByMatch.values()) {
        for (const session of clients) {
          if (!session.isAlive) {
            session.ws.terminate();
            this.removeSession(session);
            continue;
          }
          session.isAlive = false;
          if (session.ws.readyState === WebSocket.OPEN) {
            session.ws.ping();
          }
        }
      }
    }, 30_000);

    logger.info('WebSocket hub attached at /ws');
  }

  private async handleConnection(ws: WebSocket, req: IncomingMessage): Promise<void> {
    const url = new URL(req.url ?? '/ws', 'http://localhost');
    const matchId = url.searchParams.get('matchId')?.trim() || 'demo';
    const sinceRaw = url.searchParams.get('since') ?? '0';
    const parsedSince = Number.parseInt(sinceRaw, 10);
    const since = Number.isFinite(parsedSince) && parsedSince >= 0 ? parsedSince : 0;

    const session: ClientSession = {
      id: crypto.randomUUID(),
      ws,
      matchId,
      mode: 'replaying',
      queue: [],
      deferredEvents: [],
      lastSentSeq: since,
      isAlive: true,
    };

    ws.on('pong', () => {
      session.isAlive = true;
    });

    ws.on('close', () => {
      this.removeSession(session);
    });

    ws.on('error', (err) => {
      logger.warn('WebSocket client error', { sessionId: session.id, error: err.message });
      this.removeSession(session);
    });

    // Step 1 & 2: Register client IMMEDIATELY in replay mode BEFORE DB query
    let set = this.clientsByMatch.get(matchId);
    if (!set) {
      set = new Set();
      this.clientsByMatch.set(matchId, set);
    }
    set.add(session);

    try {
      const match = await prisma.match.findUnique({
        where: { id: matchId },
        select: { id: true },
      });

      if (!match) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'error', message: `Match "${matchId}" not found` }));
          ws.close(4004, 'Match not found');
        }
        this.removeSession(session);
        return;
      }

      // Step 4: Query persisted missed balls where seq > since ordered ASC
      const missedBalls = await prisma.ball.findMany({
        where: {
          matchId,
          seq: { gt: since },
        },
        orderBy: { seq: 'asc' },
      });

      if (ws.readyState !== WebSocket.OPEN) {
        this.removeSession(session);
        return;
      }

      // Step 5: Send all missed balls in ascending seq order
      for (const b of missedBalls) {
        if (ws.readyState !== WebSocket.OPEN) {
          this.removeSession(session);
          return;
        }
        const payload: BallBroadcastPayload = {
          type: 'ball',
          seq: b.seq,
          matchId: b.matchId,
          cycle: b.cycle,
          innings: b.innings,
          over: b.over,
          ball: b.ball,
          batsman: b.batsman,
          nonStriker: b.nonStriker,
          bowler: b.bowler,
          batterRuns: b.batterRuns,
          extras: b.extras,
          totalRuns: b.totalRuns,
          wickets: b.wickets,
          isLegal: b.isLegal,
          deliveryType: b.deliveryType,
          commentary: b.commentary,
        };
        ws.send(JSON.stringify(payload));
        session.lastSentSeq = b.seq;
      }

      // Steps 6-9: Synchronously sort, deduplicate, drain queue, and switch to live mode
      if (session.queue.length > 0) {
        session.queue.sort((a, b) => a.seq - b.seq);
        for (const queuedBall of session.queue) {
          if (queuedBall.seq <= session.lastSentSeq) {
            continue;
          }
          if (ws.readyState !== WebSocket.OPEN) {
            this.removeSession(session);
            return;
          }
          ws.send(JSON.stringify(queuedBall));
          session.lastSentSeq = queuedBall.seq;
        }
        session.queue.length = 0;
      }

      session.mode = 'live';

      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'replay_complete',
            matchId,
            lastSeq: session.lastSentSeq,
          })
        );
      }

      if (session.deferredEvents.length > 0) {
        for (const ev of session.deferredEvents) {
          if (ws.readyState !== WebSocket.OPEN) break;
          ws.send(JSON.stringify(ev));
        }
        session.deferredEvents.length = 0;
      }
    } catch (err) {
      logger.error('Error during WebSocket replay handoff', {
        matchId,
        since,
        error: err instanceof Error ? err.message : String(err),
      });
      this.removeSession(session);
      if (ws.readyState === WebSocket.OPEN) {
        ws.close(1011, 'Replay initialization failed');
      }
    }
  }

  broadcast(matchId: string, event: MatchWsEvent): void {
    const clients = this.clientsByMatch.get(matchId);
    if (!clients || clients.size === 0) return;

    // Serialize once per event for O(1) JSON serialization across all fans
    const serialized = JSON.stringify(event);

    for (const session of clients) {
      if (session.ws.readyState !== WebSocket.OPEN) {
        this.removeSession(session);
        continue;
      }

      if (session.mode === 'replaying') {
        if (event.type === 'ball') {
          if (session.queue.length >= MAX_REPLAY_QUEUE) {
            logger.warn('Replay queue overflow, closing slow client', { sessionId: session.id });
            session.ws.close(1013, 'Replay queue overflow');
            this.removeSession(session);
            continue;
          }
          session.queue.push(event);
        } else {
          if (session.deferredEvents.length < MAX_REPLAY_QUEUE) {
            session.deferredEvents.push(event);
          }
        }
        continue;
      }

      if (event.type === 'ball') {
        if (event.seq <= session.lastSentSeq) {
          continue;
        }
        session.lastSentSeq = event.seq;
      }

      if (session.ws.bufferedAmount > MAX_WS_BUFFERED_BYTES) {
        logger.warn('WebSocket backpressure exceeded, closing slow client', {
          sessionId: session.id,
          bufferedAmount: session.ws.bufferedAmount,
        });
        session.ws.close(1013, 'Slow consumer');
        this.removeSession(session);
        continue;
      }

      session.ws.send(serialized);
    }
  }

  private removeSession(session: ClientSession): void {
    const set = this.clientsByMatch.get(session.matchId);
    if (!set) return;
    set.delete(session);
    if (set.size === 0) {
      this.clientsByMatch.delete(session.matchId);
    }
  }

  getConnectedCount(matchId?: string): number {
    if (matchId) {
      return this.clientsByMatch.get(matchId)?.size ?? 0;
    }
    let total = 0;
    for (const set of this.clientsByMatch.values()) {
      total += set.size;
    }
    return total;
  }

  async close(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const set of this.clientsByMatch.values()) {
      for (const session of set) {
        session.ws.close(1001, 'Server shutting down');
      }
    }
    this.clientsByMatch.clear();
    if (this.wss) {
      await new Promise<void>((resolve) => {
        this.wss!.close(() => resolve());
      });
      this.wss = null;
    }
  }
}

export const wsHub = new MatchWebSocketHub();

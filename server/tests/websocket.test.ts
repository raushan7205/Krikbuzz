import http from 'node:http';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { setAIProvider } from '../src/ai/aiRegistry.js';
import { FallbackAIProvider } from '../src/ai/providers/fallbackProvider.js';
import { createApp } from '../src/app.js';
import { simulateNextDelivery } from '../src/simulator/matchEngine.js';
import { wsHub } from '../src/websocket/wsHub.js';
import { resetTestDatabase, setupTestDatabase, teardownTestDatabase } from './testHelpers.js';

interface RecordedClient {
  ws: WebSocket;
  balls: Array<{ seq: number; commentary: string | null }>;
  chats: Array<{ id: string; text: string }>;
  commentaries: Array<{ seq: number; commentary: string }>;
  replayComplete: boolean;
}

async function connectWsClient(baseWsUrl: string, since = 0): Promise<RecordedClient> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${baseWsUrl}?matchId=demo&since=${since}`);
    const state: RecordedClient = {
      ws,
      balls: [],
      chats: [],
      commentaries: [],
      replayComplete: false,
    };

    ws.on('message', (data) => {
      const msg = JSON.parse(String(data)) as {
        type: string;
        seq?: number;
        commentary?: string | null;
        message?: { id: string; text: string };
      };

      if (msg.type === 'ball' && typeof msg.seq === 'number') {
        state.balls.push({ seq: msg.seq, commentary: msg.commentary ?? null });
      } else if (msg.type === 'commentary' && typeof msg.seq === 'number' && msg.commentary) {
        state.commentaries.push({ seq: msg.seq, commentary: msg.commentary });
      } else if (msg.type === 'chat' && msg.message) {
        state.chats.push({ id: msg.message.id, text: msg.message.text });
      } else if (msg.type === 'replay_complete') {
        state.replayComplete = true;
        resolve(state);
      }
    });

    ws.on('error', reject);
  });
}

async function waitFor(condition: () => boolean, timeoutMs = 4000): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error('Timed out waiting for condition');
    }
    await new Promise((r) => setTimeout(r, 25));
  }
}

describe('WebSocket Realtime Engine, Replay & Chat Broadcast (M3 & M5)', () => {
  const app = createApp();
  let server: http.Server;
  let baseWsUrl = '';

  beforeAll(async () => {
    await setupTestDatabase();
    server = http.createServer(app);
    wsHub.attach(server);
    await new Promise<void>((resolve) => {
      server.listen(0, () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseWsUrl = `ws://127.0.0.1:${addr.port}/ws`;
        }
        resolve();
      });
    });
  });

  beforeEach(async () => {
    await resetTestDatabase();
    setAIProvider(new FallbackAIProvider());
  });

  afterAll(async () => {
    await wsHub.close();
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await teardownTestDatabase();
  });

  it('delivers identical ascending balls to multiple clients and replays missed balls without gaps or duplicates', async () => {
    const c1 = await connectWsClient(baseWsUrl, 0);
    const c2 = await connectWsClient(baseWsUrl, 0);

    // Generate seq 1..3 while both connected
    for (let i = 0; i < 3; i++) {
      await simulateNextDelivery('demo');
    }

    await waitFor(() => c1.balls.length === 3 && c2.balls.length === 3);
    expect(c1.balls.map((b) => b.seq)).toEqual([1, 2, 3]);
    expect(c2.balls.map((b) => b.seq)).toEqual([1, 2, 3]);

    // Client 2 disconnects at seq = 3
    c2.ws.close();
    await new Promise((r) => setTimeout(r, 50));

    // Generate missed balls 4..8 while client 2 is offline
    for (let i = 0; i < 5; i++) {
      await simulateNextDelivery('demo');
    }

    await waitFor(() => c1.balls.length === 8);
    expect(c1.balls.map((b) => b.seq)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);

    // Reconnect client 2 with since=3 AND simultaneously trigger live balls 9 & 10 during handoff
    const reconnectPromise = connectWsClient(baseWsUrl, 3);
    const liveDuringReplayPromise = (async () => {
      await simulateNextDelivery('demo');
      await simulateNextDelivery('demo');
    })();

    const [c2Reconnected] = await Promise.all([reconnectPromise, liveDuringReplayPromise]);
    await waitFor(() => c2Reconnected.balls.length >= 7 && c1.balls.length === 10);

    const replayedSeqs = c2Reconnected.balls.map((b) => b.seq);
    expect(replayedSeqs).toEqual([4, 5, 6, 7, 8, 9, 10]);

    // Verify zero duplicates
    expect(new Set(replayedSeqs).size).toBe(7);

    // Verify async commentary events also arrive
    await waitFor(() => c1.commentaries.length >= 1);

    c1.ws.close();
    c2Reconnected.ws.close();
  });

  it('broadcasts accepted chat messages in realtime and never broadcasts blocked messages', async () => {
    const c1 = await connectWsClient(baseWsUrl, 0);
    const c2 = await connectWsClient(baseWsUrl, 0);

    const fan = await request(app).post('/api/auth/signup').send({
      email: 'wsfan@example.com',
      password: 'password123',
      name: 'WS Fan',
    });

    // Abusive message -> 422 and NOT broadcast
    await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan.body.token}`)
      .send({ text: 'You are a bastard!' })
      .expect(422);

    // Clean message -> 201 and broadcast to both clients
    await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan.body.token}`)
      .send({ text: 'What a cracking boundary!' })
      .expect(201);

    await waitFor(() => c1.chats.length === 1 && c2.chats.length === 1);
    expect(c1.chats[0].text).toBe('What a cracking boundary!');
    expect(c2.chats[0].text).toBe('What a cracking boundary!');

    c1.ws.close();
    c2.ws.close();
  });
});

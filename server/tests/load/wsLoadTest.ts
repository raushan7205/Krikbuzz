process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5433/krikbuzz_test?schema=public';

import http from 'node:http';
import WebSocket from 'ws';

const CLIENT_COUNT = 50;
const BALL_COUNT = 10;

async function runLoadTest() {
  const [
    { setup, teardown },
    { setAIProvider },
    { FallbackAIProvider },
    { createApp },
    { simulateNextDelivery },
    { wsHub },
    { setupTestDatabase, teardownTestDatabase },
  ] = await Promise.all([
    import('../globalSetup.js'),
    import('../../src/ai/aiRegistry.js'),
    import('../../src/ai/providers/fallbackProvider.js'),
    import('../../src/app.js'),
    import('../../src/simulator/matchEngine.js'),
    import('../../src/websocket/wsHub.js'),
    import('../testHelpers.js'),
  ]);

  await setup();
  await setupTestDatabase();
  setAIProvider(new FallbackAIProvider());

  const app = createApp();
  const server = http.createServer(app);
  wsHub.attach(server);

  const port = await new Promise<number>((resolve) => {
    server.listen(0, () => {
      const addr = server.address();
      resolve(addr && typeof addr === 'object' ? addr.port : 5055);
    });
  });

  const wsUrl = `ws://127.0.0.1:${port}/ws?matchId=demo&since=0`;
  const receivedPerClient: number[][] = Array.from({ length: CLIENT_COUNT }, () => []);
  const latenciesMs: number[] = [];
  const ballSentAt = new Map<number, number>();

  const clients: WebSocket[] = await Promise.all(
    Array.from({ length: CLIENT_COUNT }, (_, idx) => {
      return new Promise<WebSocket>((resolve, reject) => {
        const ws = new WebSocket(wsUrl);
        ws.on('message', (raw) => {
          const msg = JSON.parse(String(raw)) as { type: string; seq?: number };
          if (msg.type === 'replay_complete') {
            resolve(ws);
          } else if (msg.type === 'ball' && typeof msg.seq === 'number') {
            receivedPerClient[idx].push(msg.seq);
            const sentTs = ballSentAt.get(msg.seq);
            if (sentTs !== undefined) {
              latenciesMs.push(performance.now() - sentTs);
            }
          }
        });
        ws.on('error', reject);
      });
    })
  );

  console.log(`Connected ${clients.length} simultaneous WebSocket clients.`);

  for (let i = 1; i <= BALL_COUNT; i++) {
    const startTs = performance.now();
    ballSentAt.set(i, startTs);
    await simulateNextDelivery('demo');

    const deadline = Date.now() + 3000;
    while (receivedPerClient.some((arr) => !arr.includes(i))) {
      if (Date.now() > deadline) {
        throw new Error(`Timeout waiting for all ${CLIENT_COUNT} clients to receive ball ${i}`);
      }
      await new Promise((r) => setTimeout(r, 5));
    }
  }

  latenciesMs.sort((a, b) => a - b);
  const p50 = latenciesMs[Math.floor(latenciesMs.length * 0.5)] ?? 0;
  const p95 = latenciesMs[Math.floor(latenciesMs.length * 0.95)] ?? 0;
  const max = latenciesMs[latenciesMs.length - 1] ?? 0;
  const avg = latenciesMs.reduce((s, v) => s + v, 0) / Math.max(1, latenciesMs.length);

  for (let i = 0; i < CLIENT_COUNT; i++) {
    const expected = Array.from({ length: BALL_COUNT }, (_, k) => k + 1);
    const actual = receivedPerClient[i];
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw new Error(`Client ${i} mismatch: got ${JSON.stringify(actual)}`);
    }
  }

  console.log(
    JSON.stringify(
      {
        clients: CLIENT_COUNT,
        ballsBroadcast: BALL_COUNT,
        totalDeliveriesVerified: CLIENT_COUNT * BALL_COUNT,
        avgLatencyMs: Number(avg.toFixed(2)),
        p50LatencyMs: Number(p50.toFixed(2)),
        p95LatencyMs: Number(p95.toFixed(2)),
        maxLatencyMs: Number(max.toFixed(2)),
        under1000msTarget: max < 1000,
      },
      null,
      2
    )
  );

  for (const ws of clients) {
    ws.close();
  }
  await wsHub.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await teardownTestDatabase();
  await teardown();
  process.exit(0);
}

runLoadTest().catch((err) => {
  console.error('Load test failed:', err);
  process.exit(1);
});

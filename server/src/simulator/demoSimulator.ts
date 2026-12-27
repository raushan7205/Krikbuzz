import { env } from '../config/env.js';
import { tryAcquireSimulatorLeader } from '../services/redisService.js';
import { logger } from '../utils/logger.js';
import { flushPendingOutboxEvents, simulateNextDelivery } from './matchEngine.js';

class DemoSimulator {
  private timer: NodeJS.Timeout | null = null;
  private outboxTimer: NodeJS.Timeout | null = null;
  private running = false;
  private ticking = false;
  private lastBallAt: string | null = null;
  private totalGeneratedSinceStart = 0;

  start(): void {
    if (this.running) return;
    this.running = true;

    const intervalMs = Math.min(2800, Math.max(1000, env.simulatorIntervalMs));
    logger.info('Starting autonomous demo match simulator', {
      matchId: 'demo',
      intervalMs,
    });

    this.timer = setInterval(() => {
      void this.tick();
    }, intervalMs);

    this.outboxTimer = setInterval(() => {
      void flushPendingOutboxEvents().catch(() => {});
    }, 5000);
  }

  private async tick(): Promise<void> {
    if (!this.running || this.ticking) return;
    this.ticking = true;
    try {
      const isLeader = await tryAcquireSimulatorLeader(8000);
      if (!isLeader) return;

      const ball = await simulateNextDelivery('demo');
      this.lastBallAt = new Date().toISOString();
      this.totalGeneratedSinceStart += 1;
      logger.debug('Simulated demo ball', {
        seq: ball.seq,
        over: `${ball.over}.${ball.ball}`,
        runs: ball.totalRuns,
      });
    } catch (err) {
      logger.error('Demo simulator tick error', {
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      this.ticking = false;
    }
  }

  getStatus() {
    return {
      running: this.running,
      intervalMs: Math.min(2800, Math.max(1000, env.simulatorIntervalMs)),
      lastBallAt: this.lastBallAt,
      totalGeneratedSinceStart: this.totalGeneratedSinceStart,
    };
  }

  stop(): void {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.outboxTimer) {
      clearInterval(this.outboxTimer);
      this.outboxTimer = null;
    }
  }
}

export const demoSimulator = new DemoSimulator();

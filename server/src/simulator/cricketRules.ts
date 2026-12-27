export const MAX_OVERS_PER_INNINGS = 20;
export const MAX_WICKETS = 10;

export type DeliveryType = 'normal' | 'wide' | 'noball' | 'bye' | 'legbye' | 'wicket';

export interface BallOutcome {
  batterRuns: number;
  extras: number;
  totalRuns: number;
  wickets: number;
  isLegal: boolean;
  deliveryType: DeliveryType;
}

export function formatOvers(legalBalls: number): string {
  const completedOvers = Math.floor(legalBalls / 6);
  const ballsInOver = legalBalls % 6;
  return `${completedOvers}.${ballsInOver}`;
}

export function calculateRunRate(totalRuns: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((totalRuns / legalBalls) * 6).toFixed(2));
}

export function getPredictionBucket(runs: number): '0-5' | '6-10' | '11+' {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function scorePredictionBucket(
  predicted: string,
  actualRuns: number
): { points: number; actualBucket: '0-5' | '6-10' | '11+' } {
  const actualBucket = getPredictionBucket(actualRuns);
  if (predicted === actualBucket) {
    return { points: 10, actualBucket };
  }
  const order = ['0-5', '6-10', '11+'];
  const diff = Math.abs(order.indexOf(predicted) - order.indexOf(actualBucket));
  if (diff === 1) {
    return { points: 3, actualBucket };
  }
  return { points: 0, actualBucket };
}

export function generateRealisticBallOutcome(rng: () => number = Math.random): BallOutcome {
  const roll = rng() * 100;

  // Probabilities calibrated for realistic T20 scoring (~8.5 RPO, ~5-7 wickets per innings)
  if (roll < 30) {
    return { batterRuns: 0, extras: 0, totalRuns: 0, wickets: 0, isLegal: true, deliveryType: 'normal' };
  }
  if (roll < 62) {
    return { batterRuns: 1, extras: 0, totalRuns: 1, wickets: 0, isLegal: true, deliveryType: 'normal' };
  }
  if (roll < 72) {
    return { batterRuns: 2, extras: 0, totalRuns: 2, wickets: 0, isLegal: true, deliveryType: 'normal' };
  }
  if (roll < 74) {
    return { batterRuns: 3, extras: 0, totalRuns: 3, wickets: 0, isLegal: true, deliveryType: 'normal' };
  }
  if (roll < 85) {
    return { batterRuns: 4, extras: 0, totalRuns: 4, wickets: 0, isLegal: true, deliveryType: 'normal' };
  }
  if (roll < 90.5) {
    return { batterRuns: 6, extras: 0, totalRuns: 6, wickets: 0, isLegal: true, deliveryType: 'normal' };
  }
  if (roll < 94.5) {
    return { batterRuns: 0, extras: 0, totalRuns: 0, wickets: 1, isLegal: true, deliveryType: 'wicket' };
  }
  if (roll < 97) {
    // Wide: 1 extra (occasional 2 wides)
    const extraRuns = rng() < 0.15 ? 2 : 1;
    return { batterRuns: 0, extras: extraRuns, totalRuns: extraRuns, wickets: 0, isLegal: false, deliveryType: 'wide' };
  }
  if (roll < 98.5) {
    // No-ball: 1 extra + possible batter runs (0, 1, or 4)
    const batterHitRoll = rng();
    const batterRuns = batterHitRoll < 0.5 ? 0 : batterHitRoll < 0.85 ? 1 : 4;
    return {
      batterRuns,
      extras: 1,
      totalRuns: 1 + batterRuns,
      wickets: 0,
      isLegal: false,
      deliveryType: 'noball',
    };
  }
  if (roll < 99.3) {
    // Bye
    const byeRuns = rng() < 0.75 ? 1 : 2;
    return { batterRuns: 0, extras: byeRuns, totalRuns: byeRuns, wickets: 0, isLegal: true, deliveryType: 'bye' };
  }
  // Leg bye
  const lbRuns = rng() < 0.8 ? 1 : 2;
  return { batterRuns: 0, extras: lbRuns, totalRuns: lbRuns, wickets: 0, isLegal: true, deliveryType: 'legbye' };
}

export function shouldSwapStrike(outcome: BallOutcome): boolean {
  if (outcome.wickets > 0) return false;
  if (outcome.deliveryType === 'wide' || outcome.deliveryType === 'noball') {
    const runningRuns = outcome.totalRuns - 1;
    return runningRuns % 2 === 1;
  }
  return outcome.totalRuns % 2 === 1;
}

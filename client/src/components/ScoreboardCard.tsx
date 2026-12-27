import { RefreshCw, Wifi, WifiOff } from 'lucide-react';
import type { BallEvent, MatchSummary, WsConnectionStatus } from '../types';

function formatBallBadge(ball: BallEvent): { label: string; style: string } {
  if (ball.wickets > 0) {
    return {
      label: 'W',
      style: 'bg-[#EF4444]/20 text-[#FCA5A5] border-[#EF4444]/50',
    };
  }
  if (ball.deliveryType === 'wide') {
    return {
      label: `${ball.extras}Wd`,
      style: 'bg-[#F59E0B]/15 text-[#FCD34D] border-[#F59E0B]/40',
    };
  }
  if (ball.deliveryType === 'noball') {
    return {
      label: `${ball.totalRuns}Nb`,
      style: 'bg-[#F59E0B]/15 text-[#FCD34D] border-[#F59E0B]/40',
    };
  }
  if (ball.batterRuns === 6) {
    return {
      label: '6',
      style: 'bg-[#00E676] text-[#051B0F] border-[#00E676] font-extrabold shadow-[0_0_12px_rgba(0,230,118,0.4)]',
    };
  }
  if (ball.batterRuns === 4) {
    return {
      label: '4',
      style: 'bg-[#00E676]/20 text-[#00E676] border-[#00E676]/50 font-bold',
    };
  }
  if (ball.totalRuns === 0) {
    return {
      label: '•',
      style: 'bg-[#181E27] text-[#64748B] border-[#242C38]',
    };
  }
  return {
    label: String(ball.totalRuns),
    style: 'bg-[#181E27] text-[#E2E8F0] border-[#2B3544]',
  };
}

interface ScoreboardCardProps {
  match: MatchSummary;
  liveScore: {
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
  recentBalls: BallEvent[];
  wsStatus: WsConnectionStatus;
  lastSeq: number;
  onReconnect: () => void;
}

export function ScoreboardCard({
  match,
  liveScore,
  recentBalls,
  wsStatus,
  lastSeq,
  onReconnect,
}: ScoreboardCardProps) {
  const latestBall = recentBalls[recentBalls.length - 1] ?? null;
  const lastTwelve = recentBalls.slice(-12);

  const statusMeta: Record<WsConnectionStatus, { text: string; classes: string; icon: 'live' | 'sync' | 'off' }> = {
    live: {
      text: 'LIVE STREAM',
      classes: 'bg-[#00E676]/12 text-[#00E676] border-[#00E676]/35',
      icon: 'live',
    },
    catching_up: {
      text: 'CATCHING UP',
      classes: 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/40',
      icon: 'sync',
    },
    connecting: {
      text: 'CONNECTING',
      classes: 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/40',
      icon: 'sync',
    },
    reconnecting: {
      text: 'RECONNECTING',
      classes: 'bg-[#EF4444]/15 text-[#FCA5A5] border-[#EF4444]/40',
      icon: 'off',
    },
    offline: {
      text: 'OFFLINE',
      classes: 'bg-[#EF4444]/20 text-[#FCA5A5] border-[#EF4444]/50',
      icon: 'off',
    },
  };

  const badge = statusMeta[wsStatus];
  const runsNeeded =
    liveScore.targetRuns !== null ? Math.max(0, liveScore.targetRuns - liveScore.totalRuns) : null;
  const ballsLeft = Math.max(0, 120 - liveScore.legalBalls);

  return (
    <section
      aria-label="Live Cricket Scoreboard"
      className="relative overflow-hidden rounded-2xl border border-[#222A36] bg-gradient-to-br from-[#12171F] via-[#10141B] to-[#0B0E13] p-5 sm:p-6 shadow-[0_20px_50px_rgba(0,0,0,0.45)]"
    >
      <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[#00E676]/6 blur-3xl" />

      <div className="relative flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2530] pb-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="rounded-md bg-[#181E27] border border-[#283242] px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-[#CBD5E1]">
            T20 • Innings {liveScore.currentInnings}
          </span>
          <h1 className="text-sm sm:text-base font-semibold text-[#CBD5E1]">{match.name}</h1>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tracking-wide ${badge.classes}`}
          >
            {badge.icon === 'live' && <span className="h-2 w-2 rounded-full bg-[#00E676] live-dot" />}
            {badge.icon === 'sync' && <RefreshCw className="h-3 w-3 animate-spin" />}
            {badge.icon === 'off' && <WifiOff className="h-3 w-3" />}
            {badge.text}
          </span>

          {(wsStatus === 'offline' || wsStatus === 'reconnecting') && (
            <button
              type="button"
              onClick={onReconnect}
              className="inline-flex items-center gap-1 rounded-full border border-[#2D3748] bg-[#181E27] px-2.5 py-1 text-xs font-medium text-[#E2E8F0] hover:border-[#00E676]/50 cursor-pointer"
            >
              <Wifi className="h-3 w-3 text-[#00E676]" />
              Retry
            </button>
          )}
        </div>
      </div>

      <div className="relative mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
            <span className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              {liveScore.battingTeam}
            </span>
            <span className="text-xs font-medium text-[#64748B]">vs {liveScore.bowlingTeam}</span>
          </div>

          <div className="flex flex-wrap items-baseline gap-4">
            <div className="font-mono-num text-4xl sm:text-5xl font-extrabold tracking-tight text-white">
              {liveScore.totalRuns}
              <span className="text-[#64748B]">/</span>
              {liveScore.totalWickets}
            </div>
            <div className="flex items-center gap-3 text-sm sm:text-base">
              <span className="font-mono-num rounded-lg bg-[#181E27] border border-[#242C38] px-3 py-1 font-semibold text-[#00E676]">
                {liveScore.overs} ov
              </span>
              <span className="font-mono-num text-[#94A3B8]">
                CRR <strong className="text-[#F4F6F8]">{liveScore.runRate.toFixed(2)}</strong>
              </span>
            </div>
          </div>

          {liveScore.currentInnings === 2 && liveScore.targetRuns !== null ? (
            <div className="inline-flex flex-wrap items-center gap-2 rounded-lg bg-[#00E676]/8 border border-[#00E676]/25 px-3 py-1.5 text-xs sm:text-sm text-[#A7F3D0]">
              <span>
                Target <strong className="font-mono-num text-white">{liveScore.targetRuns}</strong>
              </span>
              <span>•</span>
              <span>
                Need <strong className="font-mono-num text-[#00E676]">{runsNeeded}</strong> runs in{' '}
                <strong className="font-mono-num text-white">{ballsLeft}</strong> balls
              </span>
              {match.innings1Runs !== null && (
                <>
                  <span>•</span>
                  <span className="text-[#94A3B8]">
                    1st Inn: {match.innings1Runs}/{match.innings1Wickets} ({match.innings1Overs})
                  </span>
                </>
              )}
            </div>
          ) : (
            <p className="text-xs text-[#64748B] font-mono-num">
              Cycle #{match.cycle} • Sequence #{lastSeq}
            </p>
          )}
        </div>

        <div className="lg:col-span-5 flex flex-col gap-3 rounded-xl border border-[#1E2530] bg-[#0B0E13]/80 p-4">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span className="font-semibold uppercase tracking-wider">Last Delivery</span>
            {latestBall ? (
              <span className="font-mono-num text-[#CBD5E1]">
                {latestBall.over}.{latestBall.ball} • {latestBall.bowler} to {latestBall.batsman}
              </span>
            ) : (
              <span>Waiting for first ball...</span>
            )}
          </div>

          {latestBall && (
            <div className="flex items-center gap-3">
              {(() => {
                const b = formatBallBadge(latestBall);
                return (
                  <span
                    className={`font-mono-num inline-flex h-10 min-w-10 px-2.5 items-center justify-center rounded-xl border text-base font-bold ${b.style}`}
                  >
                    {b.label}
                  </span>
                );
              })()}
              <p className="text-xs sm:text-sm text-[#CBD5E1] line-clamp-2">
                {latestBall.commentary ??
                  `${latestBall.bowler} to ${latestBall.batsman}, ${latestBall.totalRuns} run${latestBall.totalRuns === 1 ? '' : 's'}.`}
              </p>
            </div>
          )}

          <div className="pt-2 border-t border-[#1A2029]">
            <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
              Recent Ball Sequence
            </div>
            <div className="flex flex-wrap gap-1.5">
              {lastTwelve.length === 0 ? (
                <span className="text-xs text-[#64748B]">No balls bowled yet</span>
              ) : (
                lastTwelve.map((ball) => {
                  const info = formatBallBadge(ball);
                  return (
                    <span
                      key={ball.seq}
                      title={`Seq ${ball.seq}: ${ball.over}.${ball.ball}`}
                      className={`font-mono-num inline-flex h-7 min-w-7 px-1.5 items-center justify-center rounded-md border text-xs ${info.style}`}
                    >
                      {info.label}
                    </span>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

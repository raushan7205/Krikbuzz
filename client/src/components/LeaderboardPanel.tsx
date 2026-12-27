import { useQuery } from '@tanstack/react-query';
import { Trophy } from 'lucide-react';
import { api } from '../services/api';
import type { LeaderboardEntry } from '../types';

export function LeaderboardPanel({ matchId }: { matchId: string }) {
  const { data: leaderboard = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['match-leaderboard', matchId],
    queryFn: async () => {
      const res = await api.get<{ leaderboard: LeaderboardEntry[] }>(
        `/api/matches/${matchId}/leaderboard`
      );
      return res.leaderboard;
    },
    refetchInterval: 10000,
  });

  const rankBadge = (rank: number) => {
    if (rank === 1) return 'bg-[#F59E0B]/20 text-[#FBBF24] border-[#F59E0B]/50';
    if (rank === 2) return 'bg-[#94A3B8]/20 text-[#E2E8F0] border-[#94A3B8]/50';
    if (rank === 3) return 'bg-[#B45309]/25 text-[#FDBA74] border-[#D97706]/50';
    return 'bg-[#181E27] text-[#94A3B8] border-[#242C38]';
  };

  return (
    <section
      aria-label="Prediction Leaderboard"
      className="rounded-2xl border border-[#1E2530] bg-[#11151B] p-5 space-y-4"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-[#F59E0B]" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#F4F6F8]">
            Leaderboard
          </h2>
        </div>
        <span className="text-xs text-[#64748B]">{leaderboard.length} players</span>
      </div>

      {isLoading ? (
        <div className="space-y-2 animate-pulse">
          <div className="h-10 rounded-xl bg-[#181E27]" />
          <div className="h-10 rounded-xl bg-[#181E27]" />
        </div>
      ) : isError ? (
        <div className="text-xs text-[#94A3B8] flex items-center justify-between">
          <span>Could not load leaderboard.</span>
          <button
            type="button"
            onClick={() => void refetch()}
            className="text-[#00E676] underline cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : leaderboard.length === 0 ? (
        <div className="rounded-xl border border-[#1E2530] bg-[#0B0E13] p-5 text-center text-xs text-[#64748B]">
          No predictions scored yet. Submit an over prediction to claim #1!
        </div>
      ) : (
        <div className="space-y-2">
          {leaderboard.slice(0, 10).map((entry) => (
            <div
              key={entry.userId}
              className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                entry.rank <= 3
                  ? 'border-[#2B3544] bg-[#151B24]'
                  : 'border-[#1A2029] bg-[#0B0E13]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`font-mono-num inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-bold ${rankBadge(
                    entry.rank
                  )}`}
                >
                  #{entry.rank}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-[#F4F6F8]">{entry.name}</div>
                  <div className="text-[11px] text-[#64748B]">
                    {entry.correctPredictions}/{entry.totalPredictions} exact • {entry.accuracy}% acc
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="font-mono-num text-sm font-extrabold text-[#00E676]">
                  {entry.totalPoints}
                </span>
                <span className="ml-1 text-[11px] text-[#64748B]">pts</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

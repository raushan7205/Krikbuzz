import { useQuery } from '@tanstack/react-query';
import { Award, BarChart3 } from 'lucide-react';
import { useState } from 'react';
import { api } from '../services/api';
import type { InningsSummaryItem, MatchScorecard } from '../types';

export function MatchScorecardPanel({
  matchId,
  inningsSummaries,
}: {
  matchId: string;
  inningsSummaries: InningsSummaryItem[];
}) {
  const [selectedInnings, setSelectedInnings] = useState<1 | 2>(1);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['match-scorecard', matchId],
    queryFn: async () => {
      const res = await api.get<{ scorecard: MatchScorecard }>(`/api/matches/${matchId}/scorecard`);
      return res.scorecard;
    },
    refetchInterval: 8000,
  });

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-[#1E2530] bg-[#11151B] p-5 space-y-3 animate-pulse">
        <div className="h-5 w-40 rounded bg-[#1E2530]" />
        <div className="h-24 rounded bg-[#181E27]" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="rounded-2xl border border-[#1E2530] bg-[#11151B] p-5 text-sm text-[#94A3B8] flex items-center justify-between">
        <span>Unable to load scorecard right now.</span>
        <button
          type="button"
          onClick={() => void refetch()}
          className="rounded-lg border border-[#2B3544] px-3 py-1 text-xs font-medium text-white hover:border-[#00E676]"
        >
          Retry
        </button>
      </div>
    );
  }

  const activeCard =
    selectedInnings === 2 && data.innings2 ? data.innings2 : data.innings1;

  return (
    <div className="rounded-2xl border border-[#1E2530] bg-[#11151B] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2530] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[#00E676]" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#F4F6F8]">
            Match Scorecard & Info
          </h2>
        </div>

        <div className="flex items-center gap-1.5 rounded-lg bg-[#090B0E] p-1 border border-[#1E2530]">
          <button
            type="button"
            onClick={() => setSelectedInnings(1)}
            className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
              selectedInnings === 1 || !data.innings2
                ? 'bg-[#00E676] text-[#051B0F]'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            1st Innings
          </button>
          {data.innings2 && (
            <button
              type="button"
              onClick={() => setSelectedInnings(2)}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                selectedInnings === 2
                  ? 'bg-[#00E676] text-[#051B0F]'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              2nd Innings
            </button>
          )}
        </div>
      </div>

      <div className="p-5 space-y-5">
        {inningsSummaries.length > 0 && (
          <div className="space-y-2.5">
            {inningsSummaries.map((sum) => (
              <div
                key={sum.id}
                className="rounded-xl border border-[#00E676]/25 bg-[#00E676]/[0.04] p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#00E676]">
                    <Award className="h-3.5 w-3.5" />
                    Innings {sum.innings} Summary — {sum.battingTeam}
                  </span>
                  <span className="font-mono-num text-xs font-bold text-white">
                    {sum.totalRuns}/{sum.totalWickets} ({sum.overs})
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[#E2E8F0]">{sum.summary}</p>
                <div className="flex flex-wrap gap-3 text-[11px] text-[#94A3B8]">
                  <span>Top Batter: <strong className="text-white">{sum.topBatter}</strong></span>
                  <span>Top Bowler: <strong className="text-white">{sum.topBowler}</strong></span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Recent overs strip */}
        {activeCard.recentOvers.length > 0 && (
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Recent Overs
            </h3>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {activeCard.recentOvers.slice(0, 6).map((ov) => (
                <div
                  key={ov.over}
                  className="shrink-0 rounded-xl border border-[#1E2530] bg-[#0B0E13] px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-3 mb-1">
                    <span className="font-mono-num font-semibold text-[#94A3B8]">
                      Ov {ov.over + 1}
                    </span>
                    <span className="font-mono-num font-bold text-[#00E676]">{ov.runs}r</span>
                  </div>
                  <div className="font-mono-num text-[11px] text-[#CBD5E1]">
                    {ov.balls.join(' · ')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Batting table */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
              {activeCard.battingTeam} Batting
            </h3>
            <span className="font-mono-num text-xs text-[#64748B]">
              Extras: {activeCard.extras}
            </span>
          </div>
          {activeCard.batters.length === 0 ? (
            <p className="text-xs text-[#64748B] py-2">No batting entries yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[#1E2530] text-[11px] uppercase text-[#64748B]">
                    <th className="py-2 pr-3 font-medium">Batter</th>
                    <th className="py-2 px-2 text-right font-medium">R</th>
                    <th className="py-2 px-2 text-right font-medium">B</th>
                    <th className="py-2 px-2 text-right font-medium">4s</th>
                    <th className="py-2 px-2 text-right font-medium">6s</th>
                    <th className="py-2 pl-2 text-right font-medium">SR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#181E27]">
                  {activeCard.batters.map((bat) => (
                    <tr key={bat.name}>
                      <td className="py-2 pr-3 font-medium text-[#F4F6F8]">
                        {bat.name}
                        {!bat.isOut && (
                          <span className="ml-1.5 text-[11px] text-[#00E676]" title="Not out">
                            *
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-2 text-right font-mono-num font-bold text-white">
                        {bat.runs}
                      </td>
                      <td className="py-2 px-2 text-right font-mono-num text-[#94A3B8]">
                        {bat.balls}
                      </td>
                      <td className="py-2 px-2 text-right font-mono-num text-[#94A3B8]">
                        {bat.fours}
                      </td>
                      <td className="py-2 px-2 text-right font-mono-num text-[#94A3B8]">
                        {bat.sixes}
                      </td>
                      <td className="py-2 pl-2 text-right font-mono-num text-[#CBD5E1]">
                        {bat.strikeRate.toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Bowling table */}
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
            {activeCard.bowlingTeam} Bowling
          </h3>
          {activeCard.bowlers.length === 0 ? (
            <p className="text-xs text-[#64748B] py-2">No bowling entries yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[#1E2530] text-[11px] uppercase text-[#64748B]">
                    <th className="py-2 pr-3 font-medium">Bowler</th>
                    <th className="py-2 px-2 text-right font-medium">O</th>
                    <th className="py-2 px-2 text-right font-medium">R</th>
                    <th className="py-2 px-2 text-right font-medium">W</th>
                    <th className="py-2 pl-2 text-right font-medium">Econ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#181E27]">
                  {activeCard.bowlers.map((bowl) => (
                    <tr key={bowl.name}>
                      <td className="py-2 pr-3 font-medium text-[#F4F6F8]">{bowl.name}</td>
                      <td className="py-2 px-2 text-right font-mono-num text-[#94A3B8]">
                        {bowl.overs}
                      </td>
                      <td className="py-2 px-2 text-right font-mono-num text-[#94A3B8]">
                        {bowl.runs}
                      </td>
                      <td className="py-2 px-2 text-right font-mono-num font-bold text-[#00E676]">
                        {bowl.wickets}
                      </td>
                      <td className="py-2 pl-2 text-right font-mono-num text-[#CBD5E1]">
                        {bowl.economy.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

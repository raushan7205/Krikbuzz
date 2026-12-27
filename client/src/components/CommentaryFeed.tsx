import { Sparkles, Radio } from 'lucide-react';
import type { BallEvent } from '../types';

function pillClass(ball: BallEvent): { label: string; cls: string } {
  if (ball.wickets > 0) return { label: 'W', cls: 'bg-[#EF4444] text-white' };
  if (ball.deliveryType === 'wide') return { label: `${ball.extras}Wd`, cls: 'bg-[#F59E0B]/20 text-[#FBBF24] border border-[#F59E0B]/40' };
  if (ball.deliveryType === 'noball') return { label: `${ball.totalRuns}Nb`, cls: 'bg-[#F59E0B]/20 text-[#FBBF24] border border-[#F59E0B]/40' };
  if (ball.batterRuns === 6) return { label: '6', cls: 'bg-[#00E676] text-[#051B0F] font-extrabold' };
  if (ball.batterRuns === 4) return { label: '4', cls: 'bg-[#00E676]/20 text-[#00E676] border border-[#00E676]/50' };
  if (ball.totalRuns === 0) return { label: '0', cls: 'bg-[#181E27] text-[#64748B] border border-[#242C38]' };
  return { label: String(ball.totalRuns), cls: 'bg-[#181E27] text-[#F4F6F8] border border-[#2B3544]' };
}

export function CommentaryFeed({ ballsDesc }: { ballsDesc: BallEvent[] }) {
  return (
    <div className="rounded-2xl border border-[#1E2530] bg-[#11151B] flex flex-col">
      <div className="flex items-center justify-between border-b border-[#1E2530] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-[#00E676]" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#F4F6F8]">
            Ball-by-Ball Commentary
          </h2>
        </div>
        <span className="font-mono-num text-xs text-[#64748B]">{ballsDesc.length} deliveries</span>
      </div>

      <div className="max-h-[460px] overflow-y-auto divide-y divide-[#1A2029]">
        {ballsDesc.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#64748B]">
            Waiting for the next delivery from the live simulator...
          </div>
        ) : (
          ballsDesc.slice(0, 60).map((ball, idx) => {
            const badge = pillClass(ball);
            const isLatest = idx === 0;
            return (
              <article
                key={ball.seq}
                className={`px-5 py-3.5 transition-colors ${
                  isLatest ? 'bg-[#00E676]/[0.04]' : 'hover:bg-white/[0.02]'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div className="flex flex-col items-center gap-1 pt-0.5 shrink-0">
                    <span className="font-mono-num text-xs font-semibold text-[#94A3B8]">
                      {ball.over}.{ball.ball}
                    </span>
                    <span
                      className={`font-mono-num inline-flex h-7 min-w-7 px-1.5 items-center justify-center rounded-lg text-xs font-bold ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#CBD5E1]">
                        {ball.bowler} <span className="text-[#64748B]">to</span> {ball.batsman}
                      </p>
                      <span className="font-mono-num text-[11px] text-[#64748B]">#{ball.seq}</span>
                    </div>

                    {ball.commentary ? (
                      <p className="text-sm text-[#E2E8F0] leading-relaxed">
                        {ball.commentary}
                        {ball.isAiGenerated && (
                          <span
                            title="AI-generated commentary"
                            className="ml-2 inline-flex items-center gap-0.5 rounded bg-[#00E676]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#00E676] align-middle"
                          >
                            <Sparkles className="h-2.5 w-2.5" />
                            AI
                          </span>
                        )}
                      </p>
                    ) : (
                      <p className="text-xs italic text-[#64748B] animate-pulse">
                        Generating live commentary...
                      </p>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}

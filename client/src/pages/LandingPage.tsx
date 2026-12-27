import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Bot,
  MessageSquare,
  Radio,
  RefreshCw,
  ShieldCheck,
  Target,
  Zap,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import type { MatchSummary } from '../types';

export function LandingPage() {
  const { user } = useAuth();

  const { data: demoMatch, isLoading } = useQuery({
    queryKey: ['landing-demo-match'],
    queryFn: async () => {
      const res = await api.get<{ match: MatchSummary }>('/api/matches/demo');
      return res.match;
    },
    refetchInterval: 4000,
  });

  const features = [
    {
      icon: RefreshCw,
      title: 'Zero-Gap Reconnect Replay',
      desc: 'Lost signal mid-over? Every delivery carries a strict sequence number and replays seamlessly from PostgreSQL on reconnect.',
    },
    {
      icon: Target,
      title: 'Live Over Predictions',
      desc: 'Lock in your run bucket (0–5, 6–10, 11+) before the first ball of the over and climb the instant fan leaderboard.',
    },
    {
      icon: MessageSquare,
      title: 'AI-Moderated Fan Chat',
      desc: 'Real-time stadium banter protected by sliding-window rate limits and automated AI safety moderation.',
    },
    {
      icon: Bot,
      title: 'Grounded Ask the Match',
      desc: 'Query live match leaders, partnerships, and run rates with strict PostgreSQL fact verification — zero hallucinated stats.',
    },
  ];

  return (
    <div className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 -top-40 h-96 bg-[radial-gradient(ellipse_at_top,_rgba(0,230,118,0.14),_transparent_70%)]" />

      <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-12 pb-16 sm:pt-20 sm:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#00E676]/30 bg-[#00E676]/10 px-3.5 py-1 text-xs font-semibold text-[#00E676]">
              <span className="h-2 w-2 rounded-full bg-[#00E676] live-dot" />
              Always-On Real-Time Cricket Engine
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.08]">
              Every Ball.{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#00E676] to-[#6EE7B7]">
                Zero Missed Moments.
              </span>
            </h1>

            <p className="max-w-xl text-base sm:text-lg text-[#94A3B8] leading-relaxed">
              Krikbuzz Live pairs a native WebSocket match engine with asynchronous AI commentary,
              over-by-over fan predictions, and database-grounded match intelligence.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/match/demo"
                className="inline-flex items-center gap-2 rounded-xl bg-[#00E676] px-6 py-3 text-sm font-bold text-[#051B0F] hover:bg-[#1AF087] transition-all shadow-[0_0_28px_rgba(0,230,118,0.28)]"
              >
                <Zap className="h-4 w-4" />
                Enter Live Match Centre
                <ArrowRight className="h-4 w-4" />
              </Link>

              {!user && (
                <>
                  <Link
                    to="/signup"
                    className="rounded-xl border border-[#242C38] bg-[#11151B] px-5 py-3 text-sm font-semibold text-white hover:border-[#00E676]/50 transition-colors"
                  >
                    Create Fan Account
                  </Link>
                  <Link
                    to="/login"
                    className="rounded-xl px-4 py-3 text-sm font-medium text-[#94A3B8] hover:text-white transition-colors"
                  >
                    Log in
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-[#222A36] bg-gradient-to-b from-[#131820] to-[#0D1015] p-6 shadow-[0_24px_60px_rgba(0,0,0,0.55)] space-y-5">
              <div className="flex items-center justify-between border-b border-[#1E2530] pb-3.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#00E676]">
                  <Radio className="h-3.5 w-3.5" />
                  Live Demo Match
                </span>
                <span className="font-mono-num rounded bg-[#181E27] px-2 py-0.5 text-[11px] text-[#94A3B8]">
                  matchId: demo
                </span>
              </div>

              {isLoading || !demoMatch ? (
                <div className="space-y-3 animate-pulse py-4">
                  <div className="h-5 w-48 rounded bg-[#1E2530]" />
                  <div className="h-10 w-36 rounded bg-[#1E2530]" />
                  <div className="h-4 w-56 rounded bg-[#1E2530]" />
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <div className="text-xs font-medium text-[#94A3B8]">
                      {demoMatch.teamA} vs {demoMatch.teamB}
                    </div>
                    <div className="mt-1 text-lg font-bold text-white">
                      {demoMatch.battingTeam}{' '}
                      <span className="text-xs font-normal text-[#64748B]">batting</span>
                    </div>
                  </div>

                  <div className="flex items-baseline justify-between rounded-xl border border-[#1E2530] bg-[#090B0E] px-4 py-3">
                    <div className="font-mono-num text-3xl font-extrabold text-white">
                      {demoMatch.totalRuns}/{demoMatch.totalWickets}
                    </div>
                    <div className="text-right">
                      <div className="font-mono-num text-sm font-bold text-[#00E676]">
                        {demoMatch.overs} ov
                      </div>
                      <div className="font-mono-num text-xs text-[#94A3B8]">
                        CRR {demoMatch.runRate.toFixed(2)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-[#64748B]">
                    <span>Innings {demoMatch.currentInnings} • Seq #{demoMatch.lastSeq}</span>
                    <span className="inline-flex items-center gap-1 text-[#00E676]">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Persisted in Postgres
                    </span>
                  </div>
                </div>
              )}

              <Link
                to="/match/demo"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#00E676]/40 bg-[#00E676]/10 py-2.5 text-sm font-semibold text-[#00E676] hover:bg-[#00E676] hover:text-[#06140C] transition-colors"
              >
                Watch Ball-by-Ball Stream
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-[#1A2029] bg-[#0C0F14] py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mb-10 max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              Built for Low-Latency Broadcast Reliability
            </h2>
            <p className="mt-2 text-sm text-[#94A3B8]">
              Transactional outbox delivery, race-free WebSocket replay, and non-blocking AI enrichment.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="rounded-2xl border border-[#1E2530] bg-[#11151B] p-5 space-y-3 hover:border-[#2B3544] transition-colors"
                >
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#00E676]/10 border border-[#00E676]/25 text-[#00E676]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-bold text-white">{f.title}</h3>
                  <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}

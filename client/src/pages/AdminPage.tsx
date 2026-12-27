import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, Cpu, Database, Play, ShieldAlert, Users, Wifi } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api, ApiError } from '../services/api';
import type { BallEvent, MatchSummary } from '../types';

interface AdminStatusResponse {
  simulator: {
    running: boolean;
    intervalMs: number;
    lastBallAt: string | null;
    totalGeneratedSinceStart: number;
  };
  websocket: {
    connectedClients: number;
    demoClients: number;
  };
  infrastructure: {
    redisConnected: boolean;
    aiProvider: string;
    aiConfigured: boolean;
  };
  counts: {
    users: number;
    balls: number;
    predictions: number;
    chatMessages: number;
  };
  match: MatchSummary | null;
  recentBalls: BallEvent[];
}

export function AdminPage() {
  const { user, loading } = useAuth();
  const queryClient = useQueryClient();
  const [simResult, setSimResult] = useState<string | null>(null);

  const statusQuery = useQuery({
    queryKey: ['admin-status'],
    enabled: user?.role === 'admin',
    queryFn: () => api.get<AdminStatusResponse>('/api/admin/status'),
    refetchInterval: 3000,
  });

  const simMutation = useMutation({
    mutationFn: (count: number) =>
      api.post<{ simulated: number; lastBall: BallEvent }>('/api/matches/demo/simulate', { count }),
    onSuccess: (res) => {
      setSimResult(
        `Simulated ${res.simulated} delivery(s). Latest: seq #${res.lastBall.seq} (${res.lastBall.over}.${res.lastBall.ball})`
      );
      void queryClient.invalidateQueries({ queryKey: ['admin-status'] });
    },
    onError: (err) => {
      setSimResult(err instanceof ApiError ? err.message : 'Simulation failed');
    },
  });

  if (loading) {
    return <div className="mx-auto max-w-6xl px-4 py-12 text-sm text-[#94A3B8]">Checking permissions...</div>;
  }

  if (!user || user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-4">
        <ShieldAlert className="mx-auto h-12 w-12 text-[#EF4444]" />
        <h1 className="text-xl font-bold text-white">Admin Access Required</h1>
        <p className="text-sm text-[#94A3B8]">
          This console is restricted to administrator accounts. Role enforcement is verified on the backend.
        </p>
        <Link
          to={user ? '/match/demo' : '/login'}
          className="inline-block rounded-xl bg-[#00E676] px-5 py-2 text-sm font-bold text-[#06140C]"
        >
          {user ? 'Return to Match Centre' : 'Log in as Admin'}
        </Link>
      </div>
    );
  }

  const data = statusQuery.data;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white">Match &amp; Simulator Console</h1>
          <p className="text-sm text-[#94A3B8]">
            Live operational telemetry for the demo match engine, WebSockets, and AI pipeline.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={simMutation.isPending}
            onClick={() => simMutation.mutate(1)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#00E676] px-4 py-2 text-sm font-bold text-[#06140C] hover:bg-[#1AF087] disabled:opacity-50 cursor-pointer"
          >
            <Play className="h-4 w-4" />
            Simulate 1 Ball
          </button>
          <button
            type="button"
            disabled={simMutation.isPending}
            onClick={() => simMutation.mutate(6)}
            className="inline-flex items-center gap-2 rounded-xl border border-[#2B3544] bg-[#11151B] px-4 py-2 text-sm font-semibold text-white hover:border-[#00E676]/50 disabled:opacity-50 cursor-pointer"
          >
            Simulate 1 Over (6 Balls)
          </button>
        </div>
      </div>

      {simResult && (
        <div className="rounded-xl border border-[#00E676]/30 bg-[#00E676]/10 px-4 py-2.5 text-xs sm:text-sm text-[#A7F3D0]">
          {simResult}
        </div>
      )}

      {statusQuery.isLoading || !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-[#11151B] border border-[#1E2530]" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-[#1E2530] bg-[#11151B] p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                <span>Simulator Status</span>
                <Activity className="h-4 w-4 text-[#00E676]" />
              </div>
              <div className="text-lg font-bold text-white">
                {data.simulator.running ? 'Running' : 'Stopped'}
              </div>
              <div className="font-mono-num text-xs text-[#64748B]">
                Interval: {data.simulator.intervalMs}ms • +{data.simulator.totalGeneratedSinceStart} this boot
              </div>
            </div>

            <div className="rounded-2xl border border-[#1E2530] bg-[#11151B] p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                <span>WebSocket Clients</span>
                <Wifi className="h-4 w-4 text-[#00E676]" />
              </div>
              <div className="font-mono-num text-lg font-bold text-white">
                {data.websocket.connectedClients} connected
              </div>
              <div className="font-mono-num text-xs text-[#64748B]">
                Demo room: {data.websocket.demoClients}
              </div>
            </div>

            <div className="rounded-2xl border border-[#1E2530] bg-[#11151B] p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                <span>AI &amp; Pub/Sub</span>
                <Cpu className="h-4 w-4 text-[#F59E0B]" />
              </div>
              <div className="text-lg font-bold text-white">
                {data.infrastructure.aiConfigured ? 'Gemini Active' : 'Fallback Mode'}
              </div>
              <div className="text-xs text-[#64748B]">
                Redis: {data.infrastructure.redisConnected ? 'Connected' : 'Local Single-Node'}
              </div>
            </div>

            <div className="rounded-2xl border border-[#1E2530] bg-[#11151B] p-5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                <span>PostgreSQL Records</span>
                <Database className="h-4 w-4 text-[#00E676]" />
              </div>
              <div className="font-mono-num text-lg font-bold text-white">
                {data.counts.balls} balls
              </div>
              <div className="flex items-center gap-2 text-xs text-[#64748B]">
                <Users className="h-3 w-3" />
                <span>
                  {data.counts.users} users • {data.counts.predictions} predictions
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[#1E2530] bg-[#11151B] overflow-hidden">
            <div className="border-b border-[#1E2530] px-5 py-3.5 flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-white">
                Recent Persisted Ball Events
              </h2>
              {data.match && (
                <span className="font-mono-num text-xs text-[#00E676]">
                  {data.match.battingTeam}: {data.match.totalRuns}/{data.match.totalWickets} (Inn{' '}
                  {data.match.currentInnings}, Cycle {data.match.cycle})
                </span>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[#1E2530] text-[11px] uppercase text-[#64748B]">
                    <th className="py-2.5 px-4">Seq</th>
                    <th className="py-2.5 px-3">Inn / Ov</th>
                    <th className="py-2.5 px-3">Bowler → Batter</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3 text-right">Runs</th>
                    <th className="py-2.5 px-4">Commentary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#181E27]">
                  {data.recentBalls.map((b) => (
                    <tr key={b.seq} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 px-4 font-mono-num font-bold text-[#00E676]">#{b.seq}</td>
                      <td className="py-2.5 px-3 font-mono-num text-[#CBD5E1]">
                        I{b.innings} • {b.over}.{b.ball}
                      </td>
                      <td className="py-2.5 px-3 text-[#E2E8F0]">
                        {b.bowler} → {b.batsman}
                      </td>
                      <td className="py-2.5 px-3 uppercase text-[11px] text-[#94A3B8]">
                        {b.deliveryType}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-bold text-white">
                        {b.totalRuns}
                        {b.wickets > 0 ? ' (W)' : ''}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#94A3B8] max-w-md truncate">
                        {b.commentary ?? 'Pending...'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

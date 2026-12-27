import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Lock, Target } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api, ApiError } from '../services/api';
import type { BallEvent, PredictionItem } from '../types';

const BUCKETS: Array<{ value: '0-5' | '6-10' | '11+'; label: string; hint: string }> = [
  { value: '0-5', label: '0–5 Runs', hint: 'Tight over' },
  { value: '6-10', label: '6–10 Runs', hint: 'Steady scoring' },
  { value: '11+', label: '11+ Runs', hint: 'Big hitting' },
];

export function PredictionPanel({
  matchId,
  currentInnings,
  currentOversString,
  ballsAsc,
}: {
  matchId: string;
  currentInnings: number;
  currentOversString: string;
  ballsAsc: BallEvent[];
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedBucket, setSelectedBucket] = useState<'0-5' | '6-10' | '11+'>('6-10');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [ovStr, ballStr] = currentOversString.split('.');
  const currentOver = Number.parseInt(ovStr ?? '0', 10) || 0;
  const currentBall = Number.parseInt(ballStr ?? '0', 10) || 0;

  // An over is locked as soon as any delivery (legal or wide/noball) has occurred in it
  const hasBallInCurrentOver =
    currentBall > 0 ||
    ballsAsc.some((b) => b.innings === currentInnings && b.over === currentOver);

  const targetOver = Math.min(19, hasBallInCurrentOver ? currentOver + 1 : currentOver);
  const noUpcomingOverLeft = currentOver >= 19 && hasBallInCurrentOver;

  const { data: myPredictions = [] } = useQuery({
    queryKey: ['match-predictions', matchId, user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const res = await api.get<{ predictions: PredictionItem[] }>(
        `/api/matches/${matchId}/predictions`
      );
      return res.predictions;
    },
  });

  const existingForTarget = myPredictions.find(
    (p) => p.innings === currentInnings && p.over === targetOver
  );

  const mutation = useMutation({
    mutationFn: async () => {
      return api.post<{ prediction: PredictionItem }>(`/api/matches/${matchId}/predictions`, {
        innings: currentInnings,
        over: targetOver,
        bucket: selectedBucket,
      });
    },
    onSuccess: () => {
      setFeedback({
        type: 'ok',
        text: `Prediction locked for Over ${targetOver + 1} (${targetOver}.x): ${selectedBucket} runs`,
      });
      void queryClient.invalidateQueries({ queryKey: ['match-predictions', matchId] });
      void queryClient.invalidateQueries({ queryKey: ['match-leaderboard', matchId] });
    },
    onError: (err) => {
      const msg = err instanceof ApiError ? err.message : 'Failed to submit prediction';
      setFeedback({ type: 'err', text: msg });
    },
  });

  return (
    <section
      aria-label="Over Run Predictions"
      className="rounded-2xl border border-[#1E2530] bg-[#11151B] p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-[#00E676]" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#F4F6F8]">
            Over Prediction
          </h2>
        </div>
        <span className="font-mono-num rounded-md bg-[#181E27] border border-[#242C38] px-2.5 py-0.5 text-xs font-semibold text-[#00E676]">
          Inn {currentInnings} • Over {targetOver + 1} ({targetOver}.1–{targetOver}.6)
        </span>
      </div>

      <p className="text-xs text-[#94A3B8]">
        Predict runs before the first ball of Over {targetOver + 1}. Exact ={' '}
        <strong className="text-[#00E676]">10 pts</strong>, Adjacent ={' '}
        <strong className="text-[#F59E0B]">3 pts</strong>.
      </p>

      {hasBallInCurrentOver && !noUpcomingOverLeft && (
        <div className="flex items-center gap-2 rounded-lg border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-3 py-2 text-xs text-[#FCD34D]">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span>
            Over {currentOver + 1} ({currentOver}.x) is in progress &amp; locked. Predicting for{' '}
            <strong>Over {targetOver + 1}</strong>.
          </span>
        </div>
      )}

      {!user ? (
        <div className="rounded-xl border border-[#242C38] bg-[#0B0E13] p-4 text-center space-y-2.5">
          <p className="text-xs text-[#94A3B8]">Sign in to submit over predictions and climb the leaderboard.</p>
          <Link
            to="/login"
            className="inline-block rounded-lg bg-[#00E676] px-4 py-1.5 text-xs font-semibold text-[#06140C] hover:bg-[#1AF087]"
          >
            Log in to Predict
          </Link>
        </div>
      ) : noUpcomingOverLeft ? (
        <div className="rounded-xl border border-[#242C38] bg-[#0B0E13] p-4 text-xs text-[#94A3B8]">
          Final over of the innings is underway. Next predictions open at the start of the next innings.
        </div>
      ) : existingForTarget ? (
        <div className="rounded-xl border border-[#00E676]/30 bg-[#00E676]/10 p-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-[#00E676]" />
            <div>
              <div className="text-xs font-bold text-white">
                Prediction Submitted: {existingForTarget.bucket} runs
              </div>
              <div className="text-[11px] text-[#A7F3D0]">
                Waiting for Over {targetOver + 1} to complete
              </div>
            </div>
          </div>
          <span className="font-mono-num rounded bg-[#090B0E]/60 px-2 py-0.5 text-[11px] uppercase text-[#00E676]">
            {existingForTarget.status}
          </span>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {BUCKETS.map((b) => {
              const active = selectedBucket === b.value;
              return (
                <button
                  key={b.value}
                  type="button"
                  onClick={() => {
                    setSelectedBucket(b.value);
                    setFeedback(null);
                  }}
                  className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                    active
                      ? 'border-[#00E676] bg-[#00E676]/12 shadow-[0_0_16px_rgba(0,230,118,0.15)]'
                      : 'border-[#242C38] bg-[#0B0E13] hover:border-[#3A4659]'
                  }`}
                >
                  <div className={`font-mono-num text-sm font-bold ${active ? 'text-[#00E676]' : 'text-white'}`}>
                    {b.label}
                  </div>
                  <div className="text-[11px] text-[#64748B] mt-0.5">{b.hint}</div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate()}
            className="w-full rounded-xl bg-[#00E676] py-2.5 text-sm font-bold text-[#06140C] hover:bg-[#1AF087] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {mutation.isPending
              ? 'Locking Prediction...'
              : `Submit ${selectedBucket} for Over ${targetOver + 1}`}
          </button>
        </div>
      )}

      {feedback && (
        <p
          className={`text-xs rounded-lg px-3 py-2 border ${
            feedback.type === 'ok'
              ? 'border-[#00E676]/30 bg-[#00E676]/10 text-[#A7F3D0]'
              : 'border-[#EF4444]/30 bg-[#EF4444]/10 text-[#FCA5A5]'
          }`}
        >
          {feedback.text}
        </p>
      )}

      {user && myPredictions.length > 0 && (
        <div className="pt-2 border-t border-[#1E2530] space-y-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Your Recent Predictions
          </h3>
          <div className="max-h-40 overflow-y-auto space-y-1.5">
            {myPredictions.slice(0, 6).map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-lg bg-[#0B0E13] border border-[#1A2029] px-3 py-1.5 text-xs"
              >
                <span className="font-mono-num text-[#CBD5E1]">
                  Inn {p.innings} • Ov {p.over + 1} • <strong>{p.bucket}</strong>
                </span>
                {p.status === 'scored' ? (
                  <span
                    className={`font-mono-num font-bold ${
                      p.points === 10
                        ? 'text-[#00E676]'
                        : p.points === 3
                          ? 'text-[#F59E0B]'
                          : 'text-[#64748B]'
                    }`}
                  >
                    +{p.points} pts ({p.actualRuns}r)
                  </span>
                ) : (
                  <span className="text-[11px] uppercase text-[#94A3B8]">{p.status}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

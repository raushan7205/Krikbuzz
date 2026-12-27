import { AlertTriangle, WifiOff } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { AskMatchPanel } from '../components/AskMatchPanel';
import { CommentaryFeed } from '../components/CommentaryFeed';
import { FanChatPanel } from '../components/FanChatPanel';
import { LeaderboardPanel } from '../components/LeaderboardPanel';
import { MatchScorecardPanel } from '../components/MatchScorecardPanel';
import { PredictionPanel } from '../components/PredictionPanel';
import { ScoreboardCard } from '../components/ScoreboardCard';
import { useMatchSocket } from '../hooks/useMatchSocket';

type MobileTab = 'commentary' | 'scorecard' | 'predict' | 'chat';

export function MatchCentrePage() {
  const { id } = useParams<{ id: string }>();
  const matchId = id || 'demo';
  const [mobileTab, setMobileTab] = useState<MobileTab>('commentary');

  const {
    match,
    matchLoading,
    matchError,
    refetchMatch,
    liveScore,
    ballsAsc,
    ballsDesc,
    chatMessages,
    inningsSummaries,
    wsStatus,
    lastSeq,
    reconnectNow,
  } = useMatchSocket(matchId);

  if (matchLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 space-y-6 animate-pulse">
        <div className="h-52 rounded-2xl bg-[#11151B] border border-[#1E2530]" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-96 rounded-2xl bg-[#11151B] border border-[#1E2530]" />
          <div className="lg:col-span-5 h-96 rounded-2xl bg-[#11151B] border border-[#1E2530]" />
        </div>
      </div>
    );
  }

  if (matchError || !match || !liveScore) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <AlertTriangle className="mx-auto h-10 w-10 text-[#F59E0B]" />
        <h1 className="text-xl font-bold text-white">Unable to load match "{matchId}"</h1>
        <p className="text-sm text-[#94A3B8]">
          Make sure the backend API server is running and the match exists.
        </p>
        <button
          type="button"
          onClick={() => void refetchMatch()}
          className="rounded-xl bg-[#00E676] px-5 py-2 text-sm font-bold text-[#06140C] cursor-pointer"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 space-y-6">
      {wsStatus === 'offline' && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/12 px-4 py-2.5 text-xs sm:text-sm text-[#FCA5A5]"
        >
          <span className="inline-flex items-center gap-2">
            <WifiOff className="h-4 w-4 shrink-0" />
            You are offline. Missed deliveries from sequence #{lastSeq} will replay automatically when you reconnect.
          </span>
          <button
            type="button"
            onClick={reconnectNow}
            className="shrink-0 rounded-lg border border-[#EF4444]/50 px-3 py-1 text-xs font-semibold text-white hover:bg-[#EF4444]/20"
          >
            Reconnect
          </button>
        </div>
      )}

      {wsStatus === 'catching_up' && (
        <div
          role="status"
          className="rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/12 px-4 py-2 text-xs sm:text-sm text-[#FCD34D]"
        >
          Replaying missed deliveries since sequence #{lastSeq}...
        </div>
      )}

      <ScoreboardCard
        match={match}
        liveScore={liveScore}
        recentBalls={ballsAsc}
        wsStatus={wsStatus}
        lastSeq={lastSeq}
        onReconnect={reconnectNow}
      />

      {/* Mobile section switcher */}
      <div className="lg:hidden grid grid-cols-4 gap-1.5 rounded-xl border border-[#1E2530] bg-[#11151B] p-1.5">
        {(
          [
            ['commentary', 'Live Feed'],
            ['scorecard', 'Scorecard'],
            ['predict', 'Predict'],
            ['chat', 'Chat & AI'],
          ] as Array<[MobileTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setMobileTab(key)}
            className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
              mobileTab === key
                ? 'bg-[#00E676] text-[#051B0F]'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left column: commentary & scorecard */}
        <div className="lg:col-span-7 space-y-6">
          <div className={mobileTab === 'commentary' ? 'block' : 'hidden lg:block'}>
            <CommentaryFeed ballsDesc={ballsDesc} />
          </div>
          <div className={mobileTab === 'scorecard' ? 'block' : 'hidden lg:block'}>
            <MatchScorecardPanel matchId={matchId} inningsSummaries={inningsSummaries} />
          </div>
        </div>

        {/* Right column: predictions, leaderboard, fan chat, Ask the Match */}
        <div className="lg:col-span-5 space-y-6">
          <div className={mobileTab === 'predict' ? 'block space-y-6' : 'hidden lg:block space-y-6'}>
            <PredictionPanel
              matchId={matchId}
              currentInnings={liveScore.currentInnings}
              currentOversString={liveScore.overs}
              ballsAsc={ballsAsc}
            />
            <LeaderboardPanel matchId={matchId} />
          </div>

          <div className={mobileTab === 'chat' ? 'block space-y-6' : 'hidden lg:block space-y-6'}>
            <AskMatchPanel matchId={matchId} />
            <FanChatPanel matchId={matchId} messages={chatMessages} />
          </div>
        </div>
      </div>
    </div>
  );
}

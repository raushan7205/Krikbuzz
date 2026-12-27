import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../services/api';
import {
  MatchWebSocketClient,
  type WsIncomingEvent,
} from '../services/wsClient';
import type {
  BallEvent,
  ChatMessageItem,
  InningsSummaryItem,
  MatchSummary,
  WsConnectionStatus,
} from '../types';

export function useMatchSocket(matchId: string) {
  const queryClient = useQueryClient();
  const clientRef = useRef<MatchWebSocketClient | null>(null);

  const [wsStatus, setWsStatus] = useState<WsConnectionStatus>('connecting');
  const [ballsMap, setBallsMap] = useState<Map<number, BallEvent>>(() => new Map());
  const [liveScore, setLiveScore] = useState<{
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
  } | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessageItem[]>([]);
  const [inningsSummaries, setInningsSummaries] = useState<InningsSummaryItem[]>([]);
  const [lastSeq, setLastSeq] = useState<number>(0);
  const [lastCycleSeen, setLastCycleSeen] = useState<number | null>(null);

  const matchQuery = useQuery({
    queryKey: ['match', matchId],
    queryFn: async () => {
      const res = await api.get<{ match: MatchSummary }>(`/api/matches/${matchId}`);
      return res.match;
    },
    refetchOnWindowFocus: false,
  });

  const initialBallsQuery = useQuery({
    queryKey: ['match-balls-init', matchId],
    queryFn: async () => {
      const res = await api.get<{ balls: BallEvent[] }>(`/api/matches/${matchId}/balls?since=0`);
      return res.balls;
    },
    refetchOnWindowFocus: false,
  });

  const initialChatQuery = useQuery({
    queryKey: ['match-chat', matchId],
    queryFn: async () => {
      const res = await api.get<{ messages: ChatMessageItem[] }>(`/api/matches/${matchId}/chat`);
      return res.messages;
    },
    refetchOnWindowFocus: false,
  });

  // Seed initial match data & summaries
  useEffect(() => {
    if (!matchQuery.data) return;
    setLastCycleSeen(matchQuery.data.cycle);
    if (matchQuery.data.inningsSummaries) {
      setInningsSummaries(matchQuery.data.inningsSummaries);
    }
    setLiveScore((prev) =>
      prev ?? {
        totalRuns: matchQuery.data.totalRuns,
        totalWickets: matchQuery.data.totalWickets,
        legalBalls: matchQuery.data.legalBalls,
        overs: matchQuery.data.overs,
        runRate: matchQuery.data.runRate,
        currentInnings: matchQuery.data.currentInnings,
        battingTeam: matchQuery.data.battingTeam,
        bowlingTeam: matchQuery.data.bowlingTeam,
        targetRuns: matchQuery.data.targetRuns,
        status: matchQuery.data.status,
      }
    );
  }, [matchQuery.data]);

  // Merge initial REST ball history
  useEffect(() => {
    if (!initialBallsQuery.data || initialBallsQuery.data.length === 0) return;
    setBallsMap((prev) => {
      const next = new Map(prev);
      for (const b of initialBallsQuery.data) {
        const existing = next.get(b.seq);
        if (!existing || (!existing.commentary && b.commentary)) {
          next.set(b.seq, b);
        }
      }
      return next;
    });
    const maxRestSeq = initialBallsQuery.data[initialBallsQuery.data.length - 1]?.seq ?? 0;
    if (clientRef.current && maxRestSeq > clientRef.current.getLastSeq()) {
      clientRef.current.setLastSeq(maxRestSeq);
      setLastSeq(maxRestSeq);
    }
  }, [initialBallsQuery.data]);

  // Merge initial chat history
  useEffect(() => {
    if (!initialChatQuery.data) return;
    setChatMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id));
      const merged = [...prev];
      for (const m of initialChatQuery.data) {
        if (!seen.has(m.id)) {
          merged.push(m);
        }
      }
      merged.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return merged.slice(-100);
    });
  }, [initialChatQuery.data]);

  const handleWsEvent = useCallback(
    (event: WsIncomingEvent) => {
      if (event.type === 'ball') {
        if (event.cycle !== undefined) {
          setLastCycleSeen((prevCycle) => {
            if (prevCycle !== null && event.cycle !== prevCycle) {
              setInningsSummaries([]);
              void queryClient.invalidateQueries({ queryKey: ['match', matchId] });
              void queryClient.invalidateQueries({ queryKey: ['match-predictions', matchId] });
              void queryClient.invalidateQueries({ queryKey: ['match-leaderboard', matchId] });
            }
            return event.cycle ?? prevCycle;
          });
        }

        setBallsMap((prev) => {
          const next = new Map(prev);
          const existing = next.get(event.seq);
          next.set(event.seq, {
            ...event,
            commentary: event.commentary ?? existing?.commentary ?? null,
          });
          return next;
        });

        if (event.matchScore) {
          setLiveScore(event.matchScore);
        } else {
          void queryClient.invalidateQueries({ queryKey: ['match', matchId] });
        }

        void queryClient.invalidateQueries({ queryKey: ['match-scorecard', matchId] });
        return;
      }

      if (event.type === 'commentary') {
        setBallsMap((prev) => {
          const target = prev.get(event.seq);
          if (!target) return prev;
          const next = new Map(prev);
          next.set(event.seq, {
            ...target,
            commentary: event.commentary,
            isAiGenerated: event.isAiGenerated,
          });
          return next;
        });
        return;
      }

      if (event.type === 'chat') {
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === event.message.id)) return prev;
          return [...prev, event.message].slice(-100);
        });
        return;
      }

      if (event.type === 'leaderboard') {
        void queryClient.invalidateQueries({ queryKey: ['match-leaderboard', matchId] });
        void queryClient.invalidateQueries({ queryKey: ['match-predictions', matchId] });
        return;
      }

      if (event.type === 'innings_summary') {
        setInningsSummaries((prev) => {
          const filtered = prev.filter((s) => s.innings !== event.innings);
          return [...filtered, event.summary].sort((a, b) => a.innings - b.innings);
        });
        void queryClient.invalidateQueries({ queryKey: ['match', matchId] });
      }
    },
    [matchId, queryClient]
  );

  useEffect(() => {
    const client = new MatchWebSocketClient(matchId, {
      onStatusChange: setWsStatus,
      onEvent: handleWsEvent,
      onBallProcessed: setLastSeq,
    });
    clientRef.current = client;
    setLastSeq(client.getLastSeq());
    client.connect();

    window.addEventListener('online', client.handleNetworkOnline);
    window.addEventListener('offline', client.handleNetworkOffline);

    return () => {
      window.removeEventListener('online', client.handleNetworkOnline);
      window.removeEventListener('offline', client.handleNetworkOffline);
      client.disconnect();
      clientRef.current = null;
    };
  }, [matchId, handleWsEvent]);

  const reconnectNow = useCallback(() => {
    clientRef.current?.connect();
  }, []);

  const ballsAsc = useMemo(() => {
    const list = Array.from(ballsMap.values()).sort((a, b) => a.seq - b.seq);
    if (lastCycleSeen !== null) {
      const currentCycleBalls = list.filter(
        (b) => b.cycle === undefined || b.cycle === lastCycleSeen
      );
      if (currentCycleBalls.length > 0) return currentCycleBalls;
    }
    return list;
  }, [ballsMap, lastCycleSeen]);

  const ballsDesc = useMemo(() => [...ballsAsc].reverse(), [ballsAsc]);

  return {
    match: matchQuery.data ?? null,
    matchLoading: matchQuery.isLoading,
    matchError: matchQuery.error,
    refetchMatch: matchQuery.refetch,
    liveScore,
    ballsAsc,
    ballsDesc,
    chatMessages,
    inningsSummaries,
    wsStatus,
    lastSeq,
    reconnectNow,
  };
}

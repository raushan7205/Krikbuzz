import type { BallEvent, ChatMessageItem, InningsSummaryItem, WsConnectionStatus } from '../types';

export type WsIncomingEvent =
  | (BallEvent & {
      type: 'ball';
      matchScore?: {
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
    })
  | {
      type: 'commentary';
      seq: number;
      matchId: string;
      commentary: string;
      isAiGenerated: boolean;
    }
  | {
      type: 'chat';
      matchId: string;
      message: ChatMessageItem;
    }
  | {
      type: 'leaderboard';
      matchId: string;
      over: number;
      innings: number;
    }
  | {
      type: 'innings_summary';
      matchId: string;
      innings: number;
      summary: InningsSummaryItem;
    }
  | {
      type: 'replay_complete';
      matchId: string;
      lastSeq: number;
    }
  | {
      type: 'error';
      message: string;
    };

export function getLastSeqStorageKey(matchId: string): string {
  return `krikbuzz_last_seq_${matchId}`;
}

export function readStoredLastSeq(matchId: string): number {
  try {
    const raw = localStorage.getItem(getLastSeqStorageKey(matchId));
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function persistLastSeq(matchId: string, seq: number): void {
  try {
    localStorage.setItem(getLastSeqStorageKey(matchId), String(seq));
  } catch {
    // Ignore storage quota errors
  }
}

export function buildWsUrl(matchId: string, since: number): string {
  const configured = (import.meta.env.VITE_WS_URL as string | undefined)?.trim();
  const apiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
  let base: string;
  if (configured) {
    base = configured.replace(/\/$/, '');
    if (window.location.protocol === 'https:' && base.startsWith('ws://')) {
      base = base.replace(/^ws:\/\//, 'wss://');
    }
  } else if (apiUrl) {
    const cleanApi = apiUrl.replace(/\/$/, '');
    base = cleanApi.replace(/^https:\/\//, 'wss://').replace(/^http:\/\//, 'ws://') + '/ws';
  } else {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    base = `${proto}//${window.location.host}/ws`;
  }
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}matchId=${encodeURIComponent(matchId)}&since=${since}`;
}

export class MatchWebSocketClient {
  private ws: WebSocket | null = null;
  private closedManually = false;
  private reconnectAttempt = 0;
  private reconnectTimer: number | null = null;
  private lastSeq: number;

  constructor(
    private readonly matchId: string,
    private readonly callbacks: {
      onStatusChange: (status: WsConnectionStatus) => void;
      onEvent: (event: WsIncomingEvent) => void;
      onBallProcessed?: (seq: number) => void;
    }
  ) {
    this.lastSeq = readStoredLastSeq(matchId);
  }

  public getLastSeq(): number {
    return this.lastSeq;
  }

  public setLastSeq(seq: number): void {
    if (seq > this.lastSeq) {
      this.lastSeq = seq;
      persistLastSeq(this.matchId, seq);
      this.callbacks.onBallProcessed?.(seq);
    }
  }

  public connect(): void {
    this.closedManually = false;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.callbacks.onStatusChange('offline');
      return;
    }

    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.callbacks.onStatusChange(this.reconnectAttempt > 0 ? 'reconnecting' : 'connecting');

    const url = buildWsUrl(this.matchId, this.lastSeq);
    const socket = new WebSocket(url);
    this.ws = socket;

    socket.onopen = () => {
      this.reconnectAttempt = 0;
      this.callbacks.onStatusChange('catching_up');
    };

    socket.onmessage = (msgEvent) => {
      try {
        const parsed = JSON.parse(String(msgEvent.data)) as WsIncomingEvent;
        if (parsed.type === 'replay_complete') {
          this.callbacks.onStatusChange('live');
          if (parsed.lastSeq > this.lastSeq) {
            this.setLastSeq(parsed.lastSeq);
          }
          return;
        }

        this.callbacks.onEvent(parsed);

        // Only advance stored sequence AFTER ball is successfully processed
        if (parsed.type === 'ball') {
          this.setLastSeq(parsed.seq);
        }
      } catch {
        // Ignore malformed frame
      }
    };

    socket.onclose = () => {
      this.ws = null;
      if (this.closedManually) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        this.callbacks.onStatusChange('offline');
        return;
      }
      this.scheduleReconnect();
    };

    socket.onerror = () => {
      // onclose handles reconnect
    };
  }

  public handleNetworkOnline = (): void => {
    if (this.closedManually) return;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.reconnectAttempt = 1;
    this.connect();
  };

  public handleNetworkOffline = (): void => {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.callbacks.onStatusChange('offline');
  };

  private scheduleReconnect(): void {
    this.callbacks.onStatusChange('reconnecting');
    const delay = Math.min(15_000, 1000 * Math.pow(2, this.reconnectAttempt));
    this.reconnectAttempt = Math.min(this.reconnectAttempt + 1, 6);

    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
    }
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  public disconnect(): void {
    this.closedManually = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}

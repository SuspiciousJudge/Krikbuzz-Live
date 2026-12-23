'use client';

import { useEffect, useRef, useCallback, useState } from 'react';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:4000';

type ConnectionStatus = 'connecting' | 'replaying' | 'live' | 'disconnected' | 'reconnecting';

export interface UseMatchWebSocketOptions {
  onBall?: (msg: { seq: number; ball: Record<string, unknown> }) => void;
  onChat?: (msg: { message: Record<string, unknown> }) => void;
  onCommentary?: (msg: { seq: number; commentary: string }) => void;
  onScoreboard?: (msg: { scoreboard: Record<string, unknown> }) => void;
  onInningsSummary?: (msg: { innings: number; summary: string }) => void;
}

export function useMatchWebSocket(matchId: string, options: UseMatchWebSocketOptions = {}) {
  const wsRef = useRef<WebSocket | null>(null);
  const lastSeqRef = useRef<number>(0);
  const seenSeqs = useRef<Set<number>>(new Set());
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const [status, setStatus] = useState<ConnectionStatus>('connecting');

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN || wsRef.current?.readyState === WebSocket.CONNECTING) {
      return;
    }

    const url = `${WS_URL}/ws?matchId=${matchId}&since=${lastSeqRef.current}`;
    console.log(`[WS] Connecting: ${url}`);
    setStatus('connecting');

    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('[WS] Connected');
      reconnectAttemptsRef.current = 0;
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);

        if (msg.type === 'connection') {
          if (msg.status === 'replaying') setStatus('replaying');
          else if (msg.status === 'live') setStatus('live');
          return;
        }

        if (msg.type === 'ball') {
          const seq = msg.seq as number;

          // Duplicate protection
          if (seenSeqs.current.has(seq)) return;

          // Gap detection: if we got seq but missed something between lastSeq and seq
          if (seq > lastSeqRef.current + 1 && lastSeqRef.current > 0) {
            console.warn(`[WS] Gap detected: expected ${lastSeqRef.current + 1}, got ${seq}`);
            // Gap will be filled by the server's replay on reconnect
          }

          seenSeqs.current.add(seq);
          lastSeqRef.current = Math.max(lastSeqRef.current, seq);
          optionsRef.current.onBall?.(msg);
          return;
        }

        if (msg.type === 'chat') {
          optionsRef.current.onChat?.(msg);
          return;
        }

        if (msg.type === 'commentary') {
          optionsRef.current.onCommentary?.(msg);
          return;
        }

        if (msg.type === 'scoreboard') {
          optionsRef.current.onScoreboard?.(msg);
          return;
        }

        if (msg.type === 'innings_summary') {
          optionsRef.current.onInningsSummary?.(msg);
          return;
        }
      } catch (err) {
        console.error('[WS] Parse error:', err);
      }
    };

    ws.onclose = (evt) => {
      console.log(`[WS] Closed: ${evt.code}`);
      setStatus('reconnecting');
      scheduleReconnect();
    };

    ws.onerror = (err) => {
      console.error('[WS] Error:', err);
      ws.close();
    };
  }, [matchId]);

  const scheduleReconnect = useCallback(() => {
    if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
    const attempts = reconnectAttemptsRef.current;
    const delay = Math.min(1000 * Math.pow(2, attempts), 30000);
    reconnectAttemptsRef.current++;
    console.log(`[WS] Reconnecting in ${delay}ms (attempt ${attempts + 1})`);
    reconnectTimerRef.current = setTimeout(() => {
      connect();
    }, delay);
  }, [connect]);

  useEffect(() => {
    connect();
    return () => {
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  }, [connect]);

  return { status, lastSeq: lastSeqRef.current };
}

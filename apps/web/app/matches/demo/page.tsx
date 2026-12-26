'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import Link from 'next/link';
import { useAuth } from '../../providers';
import { useMatchWebSocket } from '../../../hooks/useMatchWebSocket';
import { apiFetch } from '../../../lib/api';
import { calculateOvers, calculateRunRate } from '../../../../../packages/shared/constants';

// ── Types ─────────────────────────────────────────────────────────────────────

interface BallData {
  id: string;
  seq: number;
  overNumber: number;
  ballNumber: number;
  striker: string;
  nonStriker: string;
  bowler: string;
  runsBat: number;
  runsExtras: number;
  totalRuns: number;
  extraType: string | null;
  wicket: boolean;
  wicketType: string | null;
  playerOut: string | null;
  legalDelivery: boolean;
  scoreAfterRuns: number;
  wicketsAfter: number;
  commentary: string | null;
  ballTimestamp: string;
}

interface MatchData {
  id: string;
  name: string;
  status: string;
  teamA: string;
  teamB: string;
  currentScore: number;
  currentWickets: number;
  currentInnings: number;
  legalBallsCount?: number;
  currentOver?: number;
  runRate?: number;
}

interface ChatMsg {
  id: string;
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
}

interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  points: number;
}

type MobileTab = 'feed' | 'chat' | 'predict' | 'ask' | 'leaderboard';
type RightPanel = 'chat' | 'predict' | 'ask' | 'leaderboard';

// ── Ball helpers ───────────────────────────────────────────────────────────────

function getBallClass(ball: BallData): string {
  if (ball.wicket) return 'kb-ball-wicket';
  if (!ball.legalDelivery) return 'kb-ball-extra';
  if (ball.runsBat === 6) return 'kb-ball-six';
  if (ball.runsBat === 4) return 'kb-ball-four';
  if (ball.totalRuns === 0) return 'kb-ball-dot';
  return 'kb-ball-runs';
}

function getBallLabel(ball: BallData): string {
  if (ball.wicket) return 'W';
  if (!ball.legalDelivery) return ball.extraType === 'wide' ? 'Wd' : 'Nb';
  if (ball.runsExtras > 0) return `+${ball.totalRuns}`;
  return String(ball.runsBat);
}

function getBallEvent(ball: BallData): string {
  if (ball.wicket) return 'WICKET!';
  if (ball.runsBat === 6) return 'SIX!';
  if (ball.runsBat === 4) return 'FOUR!';
  if (!ball.legalDelivery) return ball.extraType === 'wide' ? 'Wide' : 'No ball';
  if (ball.totalRuns === 0) return 'Dot';
  return `${ball.totalRuns} run${ball.totalRuns !== 1 ? 's' : ''}`;
}

function getEventColor(ball: BallData): string {
  if (ball.wicket) return 'text-red-400';
  if (ball.runsBat === 6) return 'text-purple-400';
  if (ball.runsBat === 4) return 'text-blue-400';
  if (!ball.legalDelivery) return 'text-amber-400';
  return 'text-kb-muted';
}

// ── Insight computation ────────────────────────────────────────────────────────

interface Insight {
  icon: string;
  label: string;
  text: string;
  type: 'hot' | 'cold' | 'wicket' | 'boundary' | 'dots';
}

function computeInsights(balls: BallData[]): Insight[] {
  const legalBalls = [...balls].reverse().filter((b) => b.legalDelivery);
  if (legalBalls.length < 6) return [];
  const result: Insight[] = [];
  const last6 = legalBalls.slice(-6);
  const last6Runs = last6.reduce((s, b) => s + b.totalRuns, 0);
  if (last6Runs >= 15) {
    result.push({ icon: '🔥', label: 'BIG OVER', text: `${last6Runs} runs in the last over!`, type: 'hot' });
  } else if (last6Runs <= 2) {
    result.push({ icon: '🛡️', label: 'MAIDEN ZONE', text: `Only ${last6Runs} runs in the last over`, type: 'cold' });
  }
  const last12 = legalBalls.slice(-12);
  const sixes = last12.filter((b) => b.runsBat === 6).length;
  const fours = last12.filter((b) => b.runsBat === 4).length;
  if (sixes + fours >= 4) {
    result.push({ icon: '⚡', label: 'BOUNDARY BURST', text: `${sixes} sixes · ${fours} fours in last 12 balls`, type: 'boundary' });
  }
  const last18 = legalBalls.slice(-18);
  const wickets = last18.filter((b) => b.wicket).length;
  if (wickets >= 2) {
    result.push({ icon: '🎯', label: 'PRESSURE MOMENT', text: `${wickets} wickets in the last 3 overs`, type: 'wicket' });
  }
  const dots = last6.filter((b) => b.totalRuns === 0 && !b.wicket).length;
  if (dots >= 4 && result.length < 2) {
    result.push({ icon: '🏹', label: 'TIGHT SPELL', text: `${dots} dot balls in the last over`, type: 'dots' });
  }
  return result.slice(0, 3);
}

// ── Avatar ────────────────────────────────────────────────────────────────────

function Avatar({ name, size = 'sm' }: { name: string; size?: 'sm' | 'md' }) {
  const initials = name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const colors = ['bg-kb-green/20 text-kb-green', 'bg-blue-500/20 text-blue-400', 'bg-purple-500/20 text-purple-400', 'bg-amber-500/20 text-amber-400'];
  const color = colors[name.charCodeAt(0) % colors.length];
  const sz = size === 'sm' ? 'w-7 h-7 text-[10px]' : 'w-9 h-9 text-xs';
  return (
    <div className={`${sz} ${color} rounded-full flex items-center justify-center font-bold shrink-0`}>
      {initials}
    </div>
  );
}

// ── Feed skeleton ─────────────────────────────────────────────────────────────

function FeedSkeleton() {
  return (
    <div>
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-start gap-3 px-4 py-3 border-b border-kb-border/50">
          <div className="w-9 h-9 rounded-full kb-skeleton shrink-0" />
          <div className="flex-1 space-y-2 pt-1">
            <div className="h-3 w-28 kb-skeleton rounded" />
            <div className="h-3 w-48 kb-skeleton rounded" />
          </div>
          <div className="h-4 w-10 kb-skeleton rounded shrink-0" />
        </div>
      ))}
    </div>
  );
}

// ── Voice button ──────────────────────────────────────────────────────────────

function MicButton({ onResult, disabled }: { onResult: (text: string) => void; disabled: boolean }) {
  const [listening, setListening] = useState(false);
  const [supported] = useState(() => {
    if (typeof window === 'undefined') return false;
    return !!(
      (window as Window & { SpeechRecognition?: unknown }).SpeechRecognition ||
      (window as Window & { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
    );
  });

  const start = () => {
    const SpeechRecognitionAPI =
      (window as Window & { SpeechRecognition?: new () => SpeechRecognition }).SpeechRecognition ||
      (window as Window & { webkitSpeechRecognition?: new () => SpeechRecognition }).webkitSpeechRecognition;
    if (!SpeechRecognitionAPI) return;

    const r = new SpeechRecognitionAPI();
    r.lang = 'en-IN';
    r.interimResults = false;
    r.maxAlternatives = 1;
    setListening(true);

    r.onresult = (evt: SpeechRecognitionEvent) => {
      onResult(evt.results[0][0].transcript);
      setListening(false);
    };
    r.onerror = () => setListening(false);
    r.onend = () => setListening(false);
    r.start();
  };

  if (!supported) return null;

  return (
    <button
      type="button"
      onClick={start}
      disabled={disabled || listening}
      title={listening ? 'Listening…' : 'Ask by voice'}
      className={`flex items-center justify-center w-10 h-10 rounded-xl border transition-all duration-150 shrink-0 ${
        listening
          ? 'bg-red-500/20 border-red-500/50 text-red-400 animate-pulse'
          : 'bg-kb-surface border-kb-border text-kb-muted hover:border-kb-green/40 hover:text-kb-green'
      }`}
      aria-label={listening ? 'Listening for voice input' : 'Start voice input'}
    >
      {listening ? (
        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
          <path d="M12 1a4 4 0 014 4v6a4 4 0 01-8 0V5a4 4 0 014-4zm0 2a2 2 0 00-2 2v6a2 2 0 004 0V5a2 2 0 00-2-2zm-7 9a7 7 0 0014 0h2a9 9 0 01-18 0h2zm7 9v2h-2v-2a9.08 9.08 0 002 0z"/>
        </svg>
      ) : (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 1a4 4 0 014 4v6a4 4 0 01-8 0V5a4 4 0 014-4z"/>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 11a7 7 0 01-14 0M12 19v4M8 23h8"/>
        </svg>
      )}
    </button>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function MatchPage() {
  const { user, token, logout } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [match, setMatch] = useState<MatchData | null>(null);
  const [balls, setBalls] = useState<BallData[]>([]);
  const [currentOverBalls, setCurrentOverBalls] = useState<BallData[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatError, setChatError] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [askQuestion, setAskQuestion] = useState('');
  const [askAnswer, setAskAnswer] = useState('');
  const [askLoading, setAskLoading] = useState(false);
  const [predictionBucket, setPredictionBucket] = useState<string | null>(null);
  const [predictionStatus, setPredictionStatus] = useState<'idle' | 'submitted' | 'locked'>('idle');
  const [predictionMsg, setPredictionMsg] = useState('');
  const [activeTab, setActiveTab] = useState<MobileTab>('feed');
  const [rightPanel, setRightPanel] = useState<RightPanel>('chat');
  const [score, setScore] = useState({ runs: 0, wickets: 0 });
  const [scoreFlash, setScoreFlash] = useState<'wicket' | 'six' | 'four' | null>(null);
  const [inningsSummary, setInningsSummary] = useState<{ innings: number; summary: string } | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission>('default');

  const feedRef = useRef<HTMLDivElement>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  const chatRefDesktop = useRef<HTMLDivElement>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => { setMounted(true); }, []);

  // Online / offline detection
  useEffect(() => {
    const online = () => setIsOnline(true);
    const offline = () => setIsOnline(false);
    setIsOnline(navigator.onLine);
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
    };
  }, []);

  // Push notification permission — request once after mount
  useEffect(() => {
    if (!('Notification' in window)) return;
    setNotifPermission(Notification.permission);
    if (Notification.permission === 'default') {
      // Delay the permission prompt so it doesn't appear immediately on page load
      const t = setTimeout(() => {
        Notification.requestPermission().then((p) => setNotifPermission(p));
      }, 5000);
      return () => clearTimeout(t);
    }
  }, []);

  // Load initial data — with localStorage fallback for offline
  useEffect(() => {
    const loadData = async () => {
      try {
        const [m, { balls: b }, chats, lb] = await Promise.all([
          apiFetch<MatchData>('/api/matches/demo'),
          apiFetch<{ balls: BallData[] }>('/api/matches/demo/balls?since=0'),
          apiFetch<ChatMsg[]>('/api/matches/demo/chat'),
          apiFetch<LeaderboardEntry[]>('/api/matches/demo/leaderboard'),
        ]);
        setMatch(m);
        setScore({ runs: m.currentScore, wickets: m.currentWickets });
        setBalls(b.reverse());
        updateCurrentOverBalls(b);
        setChatMessages(chats);
        setLeaderboard(lb);
        // Persist last known state for offline use
        try {
          localStorage.setItem('kb_match', JSON.stringify(m));
          localStorage.setItem('kb_balls', JSON.stringify(b.slice(0, 50)));
        } catch {}
      } catch {
        // Offline or error — restore from localStorage
        try {
          const cm = localStorage.getItem('kb_match');
          const cb = localStorage.getItem('kb_balls');
          if (cm) {
            const m = JSON.parse(cm) as MatchData;
            setMatch(m);
            setScore({ runs: m.currentScore, wickets: m.currentWickets });
          }
          if (cb) {
            const b = JSON.parse(cb) as BallData[];
            setBalls(b);
            updateCurrentOverBalls([...b].reverse());
          }
        } catch {}
      } finally {
        setInitialLoading(false);
      }
    };
    loadData();
  }, []);

  function updateCurrentOverBalls(allBalls: BallData[]) {
    if (allBalls.length === 0) return;
    const legalCount = allBalls.filter((b) => b.legalDelivery).length;
    const over = Math.floor(legalCount / 6);
    setCurrentOverBalls(allBalls.filter((b) => b.overNumber === over));
  }

  // Show browser push notification for wickets
  const showWicketNotification = useCallback((ball: BallData) => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    try {
      const title = '🎯 WICKET! — Krikbuzz Live';
      const body = ball.playerOut
        ? `${ball.playerOut} is out! ${ball.wicketType ?? 'Dismissed'} · bowled by ${ball.bowler}`
        : `Wicket! Bowler: ${ball.bowler}`;
      new Notification(title, {
        body,
        icon: '/icon.svg',
        badge: '/icon.svg',
        tag: 'krikbuzz-wicket',
        silent: false,
      });
    } catch {}
  }, []);

  const handleBall = useCallback((msg: { seq: number; ball: Record<string, unknown> }) => {
    const ball = msg.ball as unknown as BallData;
    setBalls((prev) => {
      if (prev.some((b) => b.seq === ball.seq)) return prev;
      return [ball, ...prev];
    });
    setScore({ runs: ball.scoreAfterRuns, wickets: ball.wicketsAfter });
    setMatch((prev) => prev ? { ...prev, currentScore: ball.scoreAfterRuns, currentWickets: ball.wicketsAfter } : prev);
    setCurrentOverBalls((prev) => {
      const inSameOver = prev.length === 0 || prev[0].overNumber === ball.overNumber;
      if (!inSameOver) return [ball];
      if (prev.some((b) => b.seq === ball.seq)) return prev;
      return [...prev, ball];
    });

    // Score flash
    if (flashTimer.current) clearTimeout(flashTimer.current);
    const flash = ball.wicket ? 'wicket' : ball.runsBat === 6 ? 'six' : ball.runsBat === 4 ? 'four' : null;
    setScoreFlash(flash);
    flashTimer.current = setTimeout(() => setScoreFlash(null), 700);

    // Push notification on wicket
    if (ball.wicket) showWicketNotification(ball);
  }, [showWicketNotification]);

  const handleChat = useCallback((msg: { message: Record<string, unknown> }) => {
    const chatMsg = msg.message as unknown as ChatMsg;
    setChatMessages((prev) => [...prev, chatMsg]);
    setTimeout(() => {
      chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: 'smooth' });
      chatRefDesktop.current?.scrollTo({ top: chatRefDesktop.current.scrollHeight, behavior: 'smooth' });
    }, 50);
  }, []);

  const handleCommentary = useCallback((msg: { seq: number; commentary: string }) => {
    setBalls((prev) =>
      prev.map((b) => b.seq === msg.seq ? { ...b, commentary: msg.commentary } : b)
    );
  }, []);

  const handleInningsSummary = useCallback((msg: { innings: number; summary: string }) => {
    setInningsSummary({ innings: msg.innings, summary: msg.summary });
    setTimeout(() => setInningsSummary(null), 30000);
    setBalls([]);
    setCurrentOverBalls([]);
    setScore({ runs: 0, wickets: 0 });
  }, []);

  const { status } = useMatchWebSocket('demo', {
    onBall: handleBall,
    onChat: handleChat,
    onCommentary: handleCommentary,
    onInningsSummary: handleInningsSummary,
  });

  // Computed
  const legalBallsCount = useMemo(() => balls.filter((b) => b.legalDelivery).length, [balls]);
  const overs = calculateOvers(legalBallsCount);
  const runRate = calculateRunRate(score.runs, legalBallsCount);
  const latestBall = balls[0] ?? null;
  const currentStriker = latestBall?.striker ?? null;
  const currentNonStriker = latestBall?.nonStriker ?? null;

  const overHistory = useMemo(() => {
    if (balls.length === 0) return [];
    const map = new Map<number, BallData[]>();
    [...balls].reverse().forEach((b) => {
      if (!map.has(b.overNumber)) map.set(b.overNumber, []);
      map.get(b.overNumber)!.push(b);
    });
    return Array.from(map.entries()).sort(([a], [bk]) => a - bk).slice(-5);
  }, [balls]);

  const momentum = useMemo(() => {
    const legal = [...balls].reverse().filter((b) => b.legalDelivery);
    if (legal.length < 12) return 50;
    const last12 = legal.slice(-12);
    const recentRR = (last12.reduce((s, b) => s + b.totalRuns, 0) / 12) * 6;
    if (runRate === 0) return 50;
    const ratio = recentRR / runRate;
    return Math.min(100, Math.max(0, Math.round(ratio * 50)));
  }, [balls, runRate]);

  const insights = useMemo(() => computeInsights(balls), [balls]);

  const wsStatusLabel: Record<string, string> = {
    connecting: 'Connecting…',
    replaying: 'Catching up…',
    live: 'LIVE',
    disconnected: 'Offline',
    reconnecting: 'Reconnecting…',
  };
  const isWsLive = status === 'live';

  // Send chat
  const sendChat = async () => {
    if (!chatInput.trim() || !token) return;
    setChatLoading(true);
    setChatError('');
    try {
      await apiFetch('/api/matches/demo/chat', { method: 'POST', body: JSON.stringify({ text: chatInput }) }, token);
      setChatInput('');
    } catch (err: unknown) {
      const e = err as { status?: number; message?: string };
      if (e.status === 429) setChatError('Slow down! Too many messages.');
      else if (e.status === 422) setChatError('Message blocked by moderation.');
      else setChatError(e.message || 'Failed to send');
    } finally {
      setChatLoading(false);
    }
  };

  // Submit prediction
  const submitPrediction = async () => {
    if (!predictionBucket || !token) return;
    const nextOver = Math.floor(legalBallsCount / 6) + 1;
    try {
      await apiFetch('/api/matches/demo/predictions', {
        method: 'POST',
        body: JSON.stringify({ innings: 1, over: nextOver, bucket: predictionBucket }),
      }, token);
      setPredictionStatus('submitted');
      setPredictionMsg(`Predicted ${predictionBucket} for over ${nextOver}`);
    } catch (err: unknown) {
      const e = err as { status?: number; message?: string };
      if (e.status === 409) {
        setPredictionStatus('locked');
        setPredictionMsg('Already predicted or over has started');
      } else {
        setPredictionMsg(e.message || 'Failed to submit');
      }
    }
  };

  // Ask match
  const askMatch = async () => {
    if (!askQuestion.trim()) return;
    setAskLoading(true);
    try {
      const { answer } = await apiFetch<{ answer: string }>('/api/matches/demo/ask', {
        method: 'POST',
        body: JSON.stringify({ question: askQuestion }),
      });
      setAskAnswer(answer);
    } catch {
      setAskAnswer('Could not get answer. Please try again.');
    } finally {
      setAskLoading(false);
    }
  };

  const scoreColorClass =
    scoreFlash === 'wicket' ? 'animate-flash-red' :
    scoreFlash === 'six'    ? 'animate-flash-purple' :
    scoreFlash === 'four'   ? 'animate-flash-blue'   : '';

  // ── Sub-sections ───────────────────────────────────────────────────────────

  const BallFeed = (
    <div ref={feedRef} className="overflow-y-auto h-full">
      {initialLoading ? (
        <FeedSkeleton />
      ) : balls.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4 text-kb-muted">
          <div className="w-14 h-14 rounded-full border-2 border-dashed border-kb-border flex items-center justify-center">
            <svg className="w-6 h-6 opacity-40" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <circle cx="12" cy="12" r="10" /><path d="M12 8v4l3 3" strokeLinecap="round" />
            </svg>
          </div>
          <div className="text-center space-y-1">
            <p className="text-sm font-semibold text-kb-text/60">
              {isOnline ? 'Waiting for first ball' : 'Offline — showing last known data'}
            </p>
            {isOnline && <p className="text-xs">Start the simulator from the admin panel</p>}
          </div>
        </div>
      ) : (
        <div>
          {balls.slice(0, 50).map((ball, i) => (
            <div
              key={ball.seq}
              className={`flex items-start gap-3 px-4 py-3 border-b border-kb-border/50 hover:bg-kb-panel/50 transition-colors ${i === 0 ? 'animate-slide-in' : ''}`}
            >
              <div className={getBallClass(ball)}>{getBallLabel(ball)}</div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5">
                  <span className="font-mono text-xs text-kb-muted">{ball.overNumber}.{ball.ballNumber}</span>
                  <span className={`text-xs font-bold ${getEventColor(ball)}`}>{getBallEvent(ball)}</span>
                  <span className="text-xs text-kb-muted">{ball.striker}</span>
                  {ball.wicket && ball.playerOut && (
                    <span className="text-xs text-red-400 font-semibold">out: {ball.playerOut}</span>
                  )}
                </div>
                {ball.commentary ? (
                  <p className="text-sm text-kb-text/80 leading-snug mt-0.5">{ball.commentary}</p>
                ) : (
                  <div className="mt-1 h-3.5 w-48 kb-skeleton" />
                )}
              </div>
              <div className="text-right shrink-0">
                <span className="text-sm font-bold tabular-nums text-kb-text">{ball.scoreAfterRuns}/{ball.wicketsAfter}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const ChatPanel = (ref: React.RefObject<HTMLDivElement>) => (
    <div className="flex flex-col h-full">
      <div ref={ref} className="flex-1 overflow-y-auto p-4 space-y-3">
        {chatMessages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-kb-muted">
            <svg className="w-8 h-8 opacity-30" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a5.969 5.969 0 01-.474-.065 4.48 4.48 0 00.978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z" />
            </svg>
            <span className="text-sm">Be the first to cheer!</span>
          </div>
        ) : (
          chatMessages.map((msg) => (
            <div key={msg.id} className={`flex gap-2 items-end animate-slide-up ${msg.userId === user?.id ? 'flex-row-reverse' : ''}`}>
              <Avatar name={msg.userName} />
              <div className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm ${msg.userId === user?.id ? 'bg-kb-green/20 text-kb-green rounded-br-sm' : 'bg-kb-panel text-kb-text rounded-bl-sm'}`}>
                {msg.userId !== user?.id && (
                  <div className="text-[10px] font-bold mb-0.5 text-kb-muted uppercase tracking-wide">{msg.userName}</div>
                )}
                {msg.text}
              </div>
            </div>
          ))
        )}
      </div>
      {user ? (
        <div className="p-3 border-t border-kb-border">
          {chatError && <p className="text-red-400 text-xs mb-2">{chatError}</p>}
          <div className="flex gap-2">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && sendChat()}
              placeholder="Cheer for your team…"
              className="kb-input flex-1 py-2 text-sm"
              maxLength={500}
              aria-label="Chat message"
            />
            <button onClick={sendChat} disabled={chatLoading || !chatInput.trim()} className="btn-primary py-2 px-4 text-sm" aria-label="Send">
              {chatLoading ? (
                <span className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
              ) : (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
                </svg>
              )}
            </button>
          </div>
        </div>
      ) : (
        <div className="p-4 border-t border-kb-border text-center text-sm text-kb-muted">
          <Link href="/login" className="text-kb-green font-semibold hover:underline">Sign in</Link> to join the chat
        </div>
      )}
    </div>
  );

  const PredictPanel = (
    <div className="p-4 space-y-4 overflow-y-auto">
      {user ? (
        <div className="space-y-4">
          <div className="text-center space-y-1 py-2">
            <p className="kb-section-label">Predict next over</p>
            <p className="text-kb-muted text-sm">Over {Math.floor(legalBallsCount / 6) + 1} · How many runs?</p>
          </div>
          {predictionStatus === 'idle' ? (
            <>
              <div className="grid grid-cols-3 gap-3">
                {(['0-5', '6-10', '11+'] as const).map((bucket) => (
                  <button
                    key={bucket}
                    onClick={() => setPredictionBucket(bucket)}
                    className={`kb-bucket ${predictionBucket === bucket ? 'kb-bucket-active' : ''}`}
                    aria-pressed={predictionBucket === bucket}
                  >
                    <span className="text-2xl font-black tabular-nums text-kb-text">{bucket}</span>
                    <span className="text-[10px] font-bold uppercase tracking-widest text-kb-muted">runs</span>
                  </button>
                ))}
              </div>
              <button onClick={submitPrediction} disabled={!predictionBucket} className="btn-primary w-full">
                Lock in prediction
              </button>
              <p className="text-center text-xs text-kb-muted">+10 pts exact · +3 pts adjacent</p>
            </>
          ) : (
            <div className="text-center space-y-4 py-6">
              <div className={`w-16 h-16 mx-auto rounded-2xl flex items-center justify-center text-3xl ${predictionStatus === 'submitted' ? 'bg-kb-green/15' : 'bg-amber-500/15'}`}>
                {predictionStatus === 'submitted' ? '✅' : '🔒'}
              </div>
              <div>
                <p className="font-bold text-kb-text">{predictionStatus === 'submitted' ? 'Prediction locked!' : 'Already submitted'}</p>
                <p className="text-sm text-kb-muted mt-1">{predictionMsg}</p>
              </div>
              <button onClick={() => { setPredictionStatus('idle'); setPredictionBucket(null); setPredictionMsg(''); }} className="btn-secondary text-sm">
                New prediction
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="text-center space-y-4 py-12">
          <div className="text-4xl">🎯</div>
          <div>
            <p className="font-bold text-kb-text">Join to predict</p>
            <p className="text-sm text-kb-muted mt-1">Sign in to predict and earn points</p>
          </div>
          <Link href="/login" className="btn-primary inline-flex">Sign in</Link>
        </div>
      )}
    </div>
  );

  // ── Ask panel with voice input ─────────────────────────────────────────────
  const AskPanel = (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-kb-border space-y-3">
        <div>
          <p className="kb-section-label mb-1">Ask the Match</p>
          <p className="text-xs text-kb-muted">AI-powered cricket intelligence · Voice supported</p>
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={askQuestion}
            onChange={(e) => setAskQuestion(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && askMatch()}
            placeholder="Who is winning right now?"
            className="kb-input flex-1 py-2.5 text-sm"
            maxLength={500}
            aria-label="Ask a question about the match"
          />
          {/* Voice button — renders only if SpeechRecognition is available */}
          <MicButton onResult={(text) => setAskQuestion(text)} disabled={askLoading} />
          <button
            onClick={askMatch}
            disabled={askLoading || !askQuestion.trim()}
            className="btn-primary px-4 py-2.5 text-sm"
            aria-label="Submit question"
          >
            {askLoading ? (
              <span className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
            ) : (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
              </svg>
            )}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {askAnswer && (
          <div className="rounded-xl border border-kb-green/20 bg-kb-green/5 p-4 animate-fade-in">
            <div className="flex items-center gap-1.5 mb-2">
              <span className="text-kb-green text-xs font-bold uppercase tracking-wider">AI Answer</span>
            </div>
            <p className="text-sm text-kb-text leading-relaxed">{askAnswer}</p>
          </div>
        )}
        <div className="space-y-1.5">
          <p className="kb-section-label">Suggested questions</p>
          {[
            'Who is the top scorer?',
            'What is the current score?',
            'Who took the most wickets?',
            'What happened in the last over?',
            'How many boundaries have been hit?',
          ].map((q) => (
            <button
              key={q}
              onClick={() => { setAskQuestion(q); setAskAnswer(''); }}
              className="w-full text-left text-sm px-3 py-2.5 rounded-xl border border-kb-border bg-kb-surface hover:bg-kb-panel hover:border-kb-green/30 text-kb-text/80 transition-all duration-150"
            >
              {q}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  const LeaderboardPanel = (
    <div className="p-4 space-y-3 overflow-y-auto">
      <p className="kb-section-label">🏆 Fan Leaderboard</p>
      {leaderboard.length === 0 ? (
        <div className="text-center py-16 space-y-3 text-kb-muted">
          <div className="text-3xl">🏆</div>
          <p className="text-sm">No predictions yet. Be first!</p>
        </div>
      ) : (
        <div className="space-y-2">
          {leaderboard.map((entry) => (
            <div key={entry.userId} className={`kb-lb-row ${entry.userId === user?.id ? 'kb-lb-row-me' : 'kb-lb-row-normal'}`}>
              <span className={`text-sm font-mono font-bold w-6 text-center ${entry.rank === 1 ? 'text-amber-400' : entry.rank === 2 ? 'text-slate-300' : entry.rank === 3 ? 'text-amber-700' : 'text-kb-muted'}`}>
                {entry.rank === 1 ? '🥇' : entry.rank === 2 ? '🥈' : entry.rank === 3 ? '🥉' : `#${entry.rank}`}
              </span>
              <Avatar name={entry.name} />
              <span className="flex-1 text-sm font-semibold text-kb-text truncate">
                {entry.name}
                {entry.userId === user?.id && <span className="ml-1.5 text-[10px] text-kb-green font-bold">YOU</span>}
              </span>
              <span className="font-bold tabular-nums text-kb-amber text-sm">{entry.points} <span className="text-xs text-kb-muted font-normal">pts</span></span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const OverHistory = (
    <div className="space-y-3">
      <p className="kb-section-label px-4">Over history</p>
      <div className="space-y-1">
        {overHistory.length === 0 ? (
          <div className="px-4 py-3 text-xs text-kb-muted">No balls yet</div>
        ) : (
          overHistory.map(([overNum, overBalls]) => {
            const overRuns = overBalls.reduce((s, b) => s + b.totalRuns, 0);
            const overWickets = overBalls.filter((b) => b.wicket).length;
            const isCurrent = overNum === (overHistory[overHistory.length - 1]?.[0]);
            return (
              <div key={overNum} className={`px-4 py-2.5 ${isCurrent ? 'bg-kb-green/5 border-l-2 border-kb-green' : ''}`}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-kb-muted">Over {overNum + 1}</span>
                  <span className="text-xs font-bold tabular-nums text-kb-text">
                    {overRuns} runs{overWickets > 0 ? ` · ${overWickets}W` : ''}
                  </span>
                </div>
                <div className="flex gap-1 flex-wrap">
                  {overBalls.map((b) => (
                    <div key={b.seq} className={`${getBallClass(b)} w-7 h-7 text-xs`}>{getBallLabel(b)}</div>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  const MomentumPanel = (
    <div className="px-4 space-y-3">
      <p className="kb-section-label">Match momentum</p>
      <div>
        <div className="flex justify-between text-[10px] text-kb-muted mb-1.5 uppercase tracking-wide">
          <span>Low</span><span>High</span>
        </div>
        <div className="kb-momentum-track">
          <div
            className="kb-momentum-fill"
            style={{
              width: `${momentum}%`,
              background: momentum >= 60
                ? 'linear-gradient(90deg, var(--kb-green-dim), var(--kb-green))'
                : momentum >= 40
                ? 'linear-gradient(90deg, #d97706, #f59e0b)'
                : 'linear-gradient(90deg, #991b1b, var(--kb-red))',
            }}
          />
        </div>
        <div className="flex justify-between text-xs mt-1.5 tabular-nums">
          <span className="text-kb-muted">Recent RR</span>
          <span className="font-bold text-kb-text">{runRate.toFixed(2)}</span>
        </div>
      </div>
    </div>
  );

  const InsightsPanel = insights.length > 0 && (
    <div className="px-4 space-y-2">
      <p className="kb-section-label">Match pulse AI</p>
      {insights.map((ins, i) => (
        <div key={i} className={`kb-insight kb-insight-${ins.type}`}>
          <div className="flex items-center gap-1.5">
            <span className="text-sm">{ins.icon}</span>
            <span className="text-[10px] font-bold uppercase tracking-widest text-kb-muted">{ins.label}</span>
          </div>
          <p className="text-xs text-kb-text/80">{ins.text}</p>
        </div>
      ))}
    </div>
  );

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--kb-bg)' }}>

      {/* ── FLASH OVERLAY ───────────────────────────────────────────────────── */}
      {scoreFlash && (
        <div
          className="fixed inset-0 z-[100] pointer-events-none flex items-center justify-center"
          style={{
            background: scoreFlash === 'wicket'
              ? 'radial-gradient(ellipse at center, rgba(239,68,68,0.25) 0%, transparent 70%)'
              : scoreFlash === 'six'
              ? 'radial-gradient(ellipse at center, rgba(168,85,247,0.25) 0%, transparent 70%)'
              : 'radial-gradient(ellipse at center, rgba(64,128,255,0.2) 0%, transparent 70%)',
          }}
        >
          <div
            className="text-5xl font-black tracking-tight animate-score-pop select-none"
            style={{
              color: scoreFlash === 'wicket' ? '#ef4444' : scoreFlash === 'six' ? '#a855f7' : '#4080ff',
              textShadow: `0 0 40px ${scoreFlash === 'wicket' ? '#ef444480' : scoreFlash === 'six' ? '#a855f780' : '#4080ff80'}`,
            }}
          >
            {scoreFlash === 'wicket' ? '🎯 WICKET!' : scoreFlash === 'six' ? '💥 SIX!' : '⚡ FOUR!'}
          </div>
        </div>
      )}

      {/* ── HEADER ──────────────────────────────────────────────────────────── */}
      <header
        className="sticky top-0 z-50 border-b border-kb-border flex items-center justify-between px-4 h-12 shrink-0"
        style={{ background: 'rgba(6,9,26,0.95)', backdropFilter: 'blur(12px)' }}
      >
        <Link href="/" className="font-black text-sm tracking-tight hover:opacity-80 transition-opacity" style={{ color: 'var(--kb-text)' }}>
          KRIK<span style={{ color: 'var(--kb-green)' }}>BUZZ</span>
        </Link>

        {/* WS + online status */}
        <div className="flex items-center gap-1.5">
          {!isOnline ? (
            <span className="text-xs font-semibold text-amber-400 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              Offline
            </span>
          ) : isWsLive ? (
            <span className="live-badge gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-kb-green animate-live-pulse" />
              LIVE
            </span>
          ) : (
            <span className="text-xs font-semibold text-amber-400 flex items-center gap-1">
              <svg className="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
              </svg>
              {wsStatusLabel[status]}
            </span>
          )}
        </div>

        {/* User */}
        {!mounted ? (
          <div className="w-16 h-6 kb-skeleton rounded" />
        ) : user ? (
          <div className="flex items-center gap-2">
            <span className="text-xs text-kb-muted hidden sm:block">{user.name}</span>
            {user.role === 'admin' && (
              <Link href="/admin" className="py-1 px-2 text-xs rounded font-semibold bg-kb-blue/20 text-kb-blue hover:bg-kb-blue/30 transition-colors">
                Admin
              </Link>
            )}
            <button onClick={logout} className="btn-ghost py-1 px-2 text-xs">Sign out</button>
          </div>
        ) : (
          <Link href="/login" className="text-xs font-semibold text-kb-green hover:underline">Sign in</Link>
        )}
      </header>

      {/* ── OFFLINE BANNER ──────────────────────────────────────────────────── */}
      {!isOnline && (
        <div className="shrink-0 px-4 py-2 flex items-center gap-2 border-b border-amber-500/20 bg-amber-500/10 animate-slide-in">
          <svg className="w-3.5 h-3.5 text-amber-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <p className="text-xs text-amber-300 font-medium">You&apos;re offline — showing last known scorecard</p>
        </div>
      )}

      {/* ── NOTIFICATION PERMISSION PROMPT ──────────────────────────────────── */}
      {mounted && notifPermission === 'default' && isOnline && (
        <div className="shrink-0 px-4 py-2 flex items-center justify-between gap-3 border-b border-kb-border bg-kb-surface/80 animate-slide-in">
          <div className="flex items-center gap-2">
            <span className="text-sm">🔔</span>
            <p className="text-xs text-kb-muted">Get notified when a wicket falls</p>
          </div>
          <button
            onClick={() => Notification.requestPermission().then(setNotifPermission)}
            className="text-xs font-semibold text-kb-green hover:underline shrink-0"
          >
            Enable
          </button>
        </div>
      )}

      {/* ── INNINGS SUMMARY BANNER ──────────────────────────────────────────── */}
      {inningsSummary && (
        <div className="shrink-0 px-4 py-3 border-b border-kb-border animate-slide-up"
          style={{ background: 'linear-gradient(90deg, rgba(64,128,255,0.12) 0%, rgba(22,199,132,0.08) 100%)' }}>
          <div className="flex items-start gap-3">
            <span className="text-xl shrink-0">🏏</span>
            <div>
              <p className="text-xs font-bold text-kb-blue uppercase tracking-widest mb-1">Innings {inningsSummary.innings} Complete</p>
              <p className="text-xs text-kb-text leading-relaxed whitespace-pre-line">{inningsSummary.summary}</p>
            </div>
            <button onClick={() => setInningsSummary(null)} className="ml-auto text-kb-muted hover:text-kb-text shrink-0">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* ── SCORE HERO ──────────────────────────────────────────────────────── */}
      <section
        className="shrink-0 px-4 pt-5 pb-4 border-b border-kb-border relative overflow-hidden"
        style={{ background: 'linear-gradient(180deg, rgba(22,199,132,0.06) 0%, var(--kb-bg) 100%)' }}
      >
        <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse 80% 60% at 50% -10%, rgba(22,199,132,0.08) 0%, transparent 70%)' }} />
        <div className="relative">
          <div className="flex items-center justify-between mb-3">
            <p className="text-kb-muted text-xs font-medium">{match?.name || 'India vs Australia'}</p>
            <div className="flex items-center gap-2">
              {match && (
                <span className="text-[10px] font-bold text-kb-blue bg-kb-blue/10 border border-kb-blue/20 rounded px-1.5 py-0.5">
                  Innings {match.currentInnings}
                </span>
              )}
              <span className="text-xs font-semibold text-kb-muted tabular-nums">{overs} ov</span>
            </div>
          </div>

          <div
            className={`font-black tabular-nums leading-none mb-1 transition-all duration-300 ${scoreColorClass}`}
            style={{ fontSize: 'clamp(52px, 12vw, 80px)', color: 'var(--kb-text)' }}
            aria-live="polite"
            aria-atomic="true"
          >
            {score.runs}
            <span className="text-kb-muted" style={{ fontSize: '0.5em' }}>/{score.wickets}</span>
          </div>

          <div className="flex items-center gap-4 mb-3">
            <div className="kb-stat">
              <span className="kb-stat-val text-sm">{runRate.toFixed(2)}</span>
              <span className="kb-stat-label">Run rate</span>
            </div>
            {latestBall && (
              <div className="kb-stat">
                <span className={`kb-stat-val text-sm ${getEventColor(latestBall)}`}>{getBallEvent(latestBall)}</span>
                <span className="kb-stat-label">Last ball</span>
              </div>
            )}
            {latestBall && (
              <div className="kb-stat">
                <span className="kb-stat-val text-sm truncate max-w-[100px]">{latestBall.bowler}</span>
                <span className="kb-stat-label">Bowling</span>
              </div>
            )}
          </div>

          {currentStriker && (
            <div className="flex items-center gap-3 mb-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-kb-green">●</span>
                <span className="text-xs font-semibold text-kb-text">{currentStriker}</span>
                <span className="text-[10px] text-kb-muted">striker</span>
              </div>
              {currentNonStriker && currentNonStriker !== currentStriker && (
                <>
                  <span className="text-kb-border">·</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-kb-muted">{currentNonStriker}</span>
                    <span className="text-[10px] text-kb-muted">non-striker</span>
                  </div>
                </>
              )}
            </div>
          )}

          {currentOverBalls.length > 0 && (
            <div>
              <p className="kb-section-label mb-1.5">This over</p>
              <div className="flex gap-1.5 flex-wrap">
                {currentOverBalls.map((b, i) => (
                  <div
                    key={b.seq}
                    className={`${getBallClass(b)} ${i === currentOverBalls.length - 1 ? 'animate-ball-enter' : ''}`}
                    title={b.commentary || getBallEvent(b)}
                    aria-label={`Ball ${i + 1}: ${getBallLabel(b)}`}
                  >
                    {getBallLabel(b)}
                  </div>
                ))}
                {Array.from({ length: Math.max(0, 6 - currentOverBalls.length) }).map((_, i) => (
                  <div key={`empty-${i}`} className="w-9 h-9 rounded-full border border-kb-border/50 border-dashed" aria-hidden="true" />
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── BODY ──────────────────────────────────────────────────────────── */}

      {/* MOBILE */}
      <div className="lg:hidden flex-1 min-h-0 overflow-hidden">
        <div className="h-full overflow-hidden">
          {activeTab === 'feed' && <div className="h-full">{BallFeed}</div>}
          {activeTab === 'chat' && <div className="h-full">{ChatPanel(chatRef)}</div>}
          {activeTab === 'predict' && <div className="overflow-y-auto h-full">{PredictPanel}</div>}
          {activeTab === 'ask' && <div className="h-full flex flex-col">{AskPanel}</div>}
          {activeTab === 'leaderboard' && <div className="overflow-y-auto h-full">{LeaderboardPanel}</div>}
        </div>
      </div>

      {/* DESKTOP */}
      <div className="hidden lg:grid flex-1 min-h-0 overflow-hidden" style={{ gridTemplateColumns: '260px 1fr 340px' }}>
        <aside className="h-full border-r border-kb-border overflow-y-auto py-4 space-y-5" style={{ background: 'var(--kb-surface)' }}>
          {OverHistory}
          {MomentumPanel}
          {InsightsPanel}
        </aside>
        <main className="h-full overflow-hidden flex flex-col border-r border-kb-border">
          <div className="flex-1 overflow-hidden">{BallFeed}</div>
        </main>
        <aside className="h-full flex flex-col overflow-hidden">
          <nav className="flex border-b border-kb-border shrink-0" role="tablist">
            {(['chat', 'predict', 'ask', 'leaderboard'] as RightPanel[]).map((p) => (
              <button key={p} role="tab" aria-selected={rightPanel === p} onClick={() => setRightPanel(p)} className={`kb-tab ${rightPanel === p ? 'kb-tab-active' : ''}`}>
                {p === 'chat' ? '💬' : p === 'predict' ? '🎯' : p === 'ask' ? '🤖' : '🏆'}
                <span className="ml-1 capitalize text-[10px]">{p === 'leaderboard' ? 'Board' : p}</span>
              </button>
            ))}
          </nav>
          <div className="flex-1 overflow-hidden">
            {rightPanel === 'chat' && ChatPanel(chatRefDesktop)}
            {rightPanel === 'predict' && <div className="overflow-y-auto h-full">{PredictPanel}</div>}
            {rightPanel === 'ask' && <div className="h-full flex flex-col">{AskPanel}</div>}
            {rightPanel === 'leaderboard' && <div className="overflow-y-auto h-full">{LeaderboardPanel}</div>}
          </div>
        </aside>
      </div>

      {/* ── MOBILE BOTTOM NAV ─────────────────────────────────────────────── */}
      <nav className="lg:hidden kb-bottom-nav" role="navigation" aria-label="Main navigation">
        {(
          [
            { tab: 'feed' as MobileTab, icon: (<svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25H12" /></svg>), label: 'Feed' },
            { tab: 'chat' as MobileTab, icon: (<svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a5.969 5.969 0 01-.474-.065 4.48 4.48 0 00.978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z" /></svg>), label: 'Chat' },
            { tab: 'predict' as MobileTab, icon: (<svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>), label: 'Predict' },
            { tab: 'ask' as MobileTab, icon: (<svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" /></svg>), label: 'Ask AI' },
            { tab: 'leaderboard' as MobileTab, icon: (<svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M16.5 18.75h-9m9 0a3 3 0 013 3h-15a3 3 0 013-3m9 0v-3.375c0-.621-.503-1.125-1.125-1.125h-.871M7.5 18.75v-3.375c0-.621.504-1.125 1.125-1.125h.872m5.007 0H9.497m5.007 0a7.454 7.454 0 01-.982-3.172M9.497 14.25a7.454 7.454 0 00.981-3.172M5.25 4.236c-.982.143-1.954.317-2.916.52A6.003 6.003 0 007.73 9.728M5.25 4.236V4.5c0 2.108.966 3.99 2.48 5.228M5.25 4.236V2.721C7.456 2.41 9.71 2.25 12 2.25c2.291 0 4.545.16 6.75.47v1.516M7.73 9.728a6.726 6.726 0 002.748 1.35m8.272-6.842V4.5c0 2.108-.966 3.99-2.48 5.228m2.48-5.492a46.32 46.32 0 012.916.52 6.003 6.003 0 01-5.395 4.972m0 0a6.726 6.726 0 01-2.749 1.35m0 0a6.772 6.772 0 01-3.044 0" /></svg>), label: 'Board' },
          ] as { tab: MobileTab; icon: React.ReactNode; label: string }[]
        ).map(({ tab, icon, label }) => (
          <button key={tab} onClick={() => setActiveTab(tab)} className={`kb-nav-item ${activeTab === tab ? 'kb-nav-item-active' : ''}`} aria-current={activeTab === tab ? 'page' : undefined}>
            {icon}
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

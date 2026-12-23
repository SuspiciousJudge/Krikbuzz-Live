'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { calculateOvers, calculateRunRate } from '../../../packages/shared/constants';

interface LiveMatchData {
  id: string;
  name: string;
  status: string;
  teamA: string;
  teamB: string;
  currentScore: number;
  currentWickets: number;
  currentInnings: number;
  currentOver?: number;
  runRate?: number;
}

function ScoreSkeleton() {
  return (
    <div className="space-y-2 animate-pulse">
      <div className="h-14 w-40 bg-kb-border/50 rounded-lg mx-auto" />
      <div className="h-4 w-24 bg-kb-border/40 rounded mx-auto" />
    </div>
  );
}

export default function HomePage() {
  const [match, setMatch] = useState<LiveMatchData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<LiveMatchData>('/api/matches/demo')
      .then(setMatch)
      .catch(() => setMatch(null))
      .finally(() => setLoading(false));
  }, []);

  const overs = match ? calculateOvers(match.currentOver ?? 0) : '0.0';
  const runRate = match ? calculateRunRate(match.currentScore, match.currentOver ?? 0) : 0;

  return (
    <main
      className="min-h-screen flex flex-col items-center justify-center p-6 relative overflow-hidden"
      style={{ background: 'var(--kb-bg)' }}
    >
      {/* Background effects */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 70% 60% at 50% 35%, rgba(22,199,132,0.08) 0%, transparent 65%)',
        }}
      />
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.025]"
        style={{
          backgroundImage:
            'linear-gradient(var(--kb-border) 1px, transparent 1px), linear-gradient(90deg, var(--kb-border) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      <div className="relative z-10 w-full max-w-sm space-y-8">

        {/* Brand */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-kb-green border border-kb-green/30 bg-kb-green/10 rounded-full px-4 py-1.5 mb-1">
            <span className="w-1.5 h-1.5 rounded-full bg-kb-green animate-live-pulse" />
            Live Now
          </div>

          <h1
            className="font-black tracking-tight leading-none"
            style={{ fontSize: 'clamp(52px, 14vw, 88px)', color: 'var(--kb-text)' }}
          >
            KRIK<span style={{ color: 'var(--kb-green)' }}>BUZZ</span>
          </h1>
          <p className="text-kb-muted text-base font-medium tracking-wide">
            Live cricket. Intelligently.
          </p>
        </div>

        {/* Live match card */}
        <div
          className="rounded-2xl border border-kb-border overflow-hidden text-left"
          style={{ background: 'var(--kb-panel)' }}
        >
          {/* Card header */}
          <div className="flex items-center justify-between px-5 py-3 border-b border-kb-border">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold tracking-widest uppercase text-kb-muted">
                {match?.name ?? 'India vs Australia'}
              </span>
            </div>
            <span className="live-badge">
              <span className="w-1.5 h-1.5 rounded-full bg-kb-green animate-live-pulse" />
              LIVE
            </span>
          </div>

          {/* Score block */}
          <div className="px-5 py-5 space-y-3">
            {loading ? (
              <ScoreSkeleton />
            ) : match ? (
              <>
                <div className="flex items-end justify-between">
                  <div>
                    <p className="text-kb-muted text-[11px] font-semibold uppercase tracking-widest mb-1">
                      Innings {match.currentInnings}
                    </p>
                    <div className="flex items-baseline gap-2">
                      <span
                        className="font-black tabular-nums leading-none"
                        style={{ fontSize: 'clamp(44px, 12vw, 60px)', color: 'var(--kb-text)' }}
                      >
                        {match.currentScore}
                        <span
                          className="text-kb-muted"
                          style={{ fontSize: '0.5em' }}
                        >/{match.currentWickets}</span>
                      </span>
                    </div>
                  </div>
                  <div className="text-right space-y-1">
                    <div>
                      <span className="text-kb-text font-bold tabular-nums">{overs}</span>
                      <span className="text-kb-muted text-xs ml-1">ov</span>
                    </div>
                    <div>
                      <span className="text-kb-green font-bold tabular-nums">{runRate.toFixed(2)}</span>
                      <span className="text-kb-muted text-xs ml-1">rr</span>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="text-center py-2">
                <p className="text-kb-muted text-sm">Match data unavailable</p>
              </div>
            )}
          </div>

          {/* CTA */}
          <Link
            href="/matches/demo"
            className="flex items-center justify-between px-5 py-4 group transition-colors hover:bg-kb-green/5 border-t border-kb-border"
          >
            <span className="font-bold text-kb-green text-sm tracking-wide">Watch Live Match</span>
            <svg
              className="w-4 h-4 text-kb-green group-hover:translate-x-0.5 transition-transform"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        </div>

        {/* Feature pills */}
        <div className="flex flex-wrap justify-center gap-2">
          {[
            '⚡ Ball-by-ball feed',
            '🤖 AI commentary',
            '🎯 Predict scores',
            '💬 Fan chat',
            '📊 Leaderboard',
          ].map((f) => (
            <span
              key={f}
              className="text-xs font-medium text-kb-muted border border-kb-border rounded-full px-3 py-1"
              style={{ background: 'var(--kb-surface)' }}
            >
              {f}
            </span>
          ))}
        </div>

        {/* Auth links */}
        <div className="flex gap-6 justify-center text-sm">
          <Link
            href="/login"
            className="text-kb-text font-semibold hover:text-kb-green transition-colors"
          >
            Sign in
          </Link>
          <span className="text-kb-border select-none">|</span>
          <Link
            href="/signup"
            className="text-kb-green font-semibold hover:text-kb-green-dim transition-colors"
          >
            Create account
          </Link>
        </div>
      </div>
    </main>
  );
}

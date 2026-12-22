import Link from 'next/link';

export default function HomePage() {
  return (
    <main
      className="min-h-screen flex flex-col items-center justify-center p-6 relative overflow-hidden"
      style={{ background: 'var(--kb-bg)' }}
    >
      {/* Radial glow behind content */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 60% 50% at 50% 40%, rgba(22,199,132,0.07) 0%, transparent 70%)',
        }}
      />

      {/* Grid texture */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.03]"
        style={{
          backgroundImage:
            'linear-gradient(var(--kb-border) 1px, transparent 1px), linear-gradient(90deg, var(--kb-border) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      <div className="relative z-10 text-center max-w-lg w-full space-y-10">

        {/* Logo */}
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-kb-green border border-kb-green/30 bg-kb-green/10 rounded-full px-4 py-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-kb-green animate-live-pulse" />
            Live Now
          </div>

          <h1
            className="font-black tracking-tight leading-none"
            style={{ fontSize: 'clamp(48px, 10vw, 80px)', color: 'var(--kb-text)' }}
          >
            KRIK<span style={{ color: 'var(--kb-green)' }}>BUZZ</span>
          </h1>
          <p className="text-kb-muted text-lg font-medium">
            Real-time cricket — ball by ball
          </p>
        </div>

        {/* Live match card */}
        <div
          className="rounded-2xl border border-kb-border overflow-hidden text-left"
          style={{ background: 'var(--kb-panel)' }}
        >
          <div className="flex items-center justify-between px-4 py-2 border-b border-kb-border">
            <span className="text-[10px] font-bold tracking-widest uppercase text-kb-muted">Demo Match</span>
            <span className="live-badge">
              <span className="w-1.5 h-1.5 rounded-full bg-kb-green animate-live-pulse" />
              LIVE
            </span>
          </div>

          <div className="px-5 py-5">
            <p className="text-kb-muted text-xs font-medium mb-1 uppercase tracking-wider">India T20 Demo</p>
            <div className="flex items-baseline gap-2">
              <span
                className="font-black tabular-nums leading-none"
                style={{ fontSize: 'clamp(40px, 8vw, 56px)', color: 'var(--kb-text)' }}
              >
                —/—
              </span>
              <span className="text-kb-muted text-sm font-medium">LIVE</span>
            </div>
            <p className="text-kb-muted text-xs mt-1">Ball-by-ball · AI Commentary · Predictions</p>
          </div>

          <Link
            href="/matches/demo"
            className="flex items-center justify-between px-5 py-4 group transition-colors hover:bg-kb-green/5 border-t border-kb-border"
          >
            <span className="font-bold text-kb-green text-sm">Watch Live Match</span>
            <svg className="w-4 h-4 text-kb-green group-hover:translate-x-0.5 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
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
          <span className="text-kb-border">|</span>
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

'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../providers';
import { apiFetch } from '../../lib/api';

interface Match {
  id: string;
  name: string;
  status: string;
  currentInnings: number;
  currentScore: number;
  currentWickets: number;
  currentOver: number;
}

export default function AdminPage() {
  const { user, token } = useAuth();
  const router = useRouter();
  const [matches, setMatches] = useState<Match[]>([]);
  const [simStatus, setSimStatus] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ id: '', name: '', teamA: '', teamB: '' });
  const [formError, setFormError] = useState('');
  const [formLoading, setFormLoading] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    if (!mounted) return;
    if (!user) { router.push('/login'); return; }
    if (user.role !== 'admin') { router.push('/'); return; }
    loadMatches();
  }, [mounted, user]);

  async function loadMatches() {
    setLoading(true);
    try {
      const data = await apiFetch<Match[]>('/api/matches');
      setMatches(data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setFormLoading(true);
    try {
      await apiFetch('/api/matches', {
        method: 'POST',
        body: JSON.stringify(form),
      }, token);
      setForm({ id: '', name: '', teamA: '', teamB: '' });
      await loadMatches();
    } catch (err: unknown) {
      setFormError((err as Error).message || 'Failed to create match');
    } finally {
      setFormLoading(false);
    }
  }

  async function toggleSimulator(matchId: string, running: boolean) {
    const action = running ? 'stop' : 'start';
    try {
      await apiFetch(`/api/matches/${matchId}/simulator/${action}`, { method: 'POST' }, token);
      setSimStatus((prev) => ({ ...prev, [matchId]: !running }));
    } catch (err: unknown) {
      alert((err as Error).message || 'Failed to toggle simulator');
    }
  }

  if (!mounted) return null;

  return (
    <div className="min-h-screen" style={{ background: 'var(--kb-bg)' }}>
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-kb-border px-6 h-14 flex items-center justify-between"
        style={{ background: 'rgba(6,9,26,0.95)', backdropFilter: 'blur(12px)' }}>
        <div className="flex items-center gap-3">
          <Link href="/" className="font-black text-sm tracking-tight" style={{ color: 'var(--kb-text)' }}>
            KRIK<span style={{ color: 'var(--kb-green)' }}>BUZZ</span>
          </Link>
          <span className="text-kb-muted text-xs">/ Admin</span>
        </div>
        <span className="text-xs text-kb-muted">{user?.name}</span>
      </header>

      <div className="max-w-4xl mx-auto px-6 py-8 space-y-8">

        {/* Create Match */}
        <section>
          <h2 className="text-lg font-bold text-kb-text mb-4">Create New Match</h2>
          <form onSubmit={handleCreate} className="kb-card p-5 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="kb-section-label block mb-1">Match ID</label>
                <input
                  className="kb-input w-full"
                  placeholder="e.g. ipl-2025-final"
                  value={form.id}
                  onChange={(e) => setForm((p) => ({ ...p, id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') }))}
                  required
                />
                <p className="text-[10px] text-kb-muted mt-1">Lowercase, letters/numbers/hyphens only</p>
              </div>
              <div>
                <label className="kb-section-label block mb-1">Match Name</label>
                <input
                  className="kb-input w-full"
                  placeholder="e.g. India vs Australia T20"
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label className="kb-section-label block mb-1">Team A</label>
                <input
                  className="kb-input w-full"
                  placeholder="e.g. India"
                  value={form.teamA}
                  onChange={(e) => setForm((p) => ({ ...p, teamA: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label className="kb-section-label block mb-1">Team B</label>
                <input
                  className="kb-input w-full"
                  placeholder="e.g. Australia"
                  value={form.teamB}
                  onChange={(e) => setForm((p) => ({ ...p, teamB: e.target.value }))}
                  required
                />
              </div>
            </div>
            {formError && <p className="text-red-400 text-xs">{formError}</p>}
            <button type="submit" className="btn-primary" disabled={formLoading}>
              {formLoading ? 'Creating…' : '+ Create Match'}
            </button>
          </form>
        </section>

        {/* Matches List */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-kb-text">All Matches</h2>
            <button onClick={loadMatches} className="btn-ghost text-xs px-3 py-1">Refresh</button>
          </div>

          {loading ? (
            <div className="text-kb-muted text-sm py-8 text-center">Loading…</div>
          ) : matches.length === 0 ? (
            <div className="kb-card p-8 text-center text-kb-muted text-sm">No matches yet. Create one above.</div>
          ) : (
            <div className="space-y-3">
              {matches.map((match) => {
                const running = simStatus[match.id] ?? false;
                return (
                  <div key={match.id} className="kb-card p-4 flex items-center gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <p className="font-semibold text-kb-text text-sm truncate">{match.name}</p>
                        <span className="text-[10px] font-mono text-kb-muted bg-kb-border px-1.5 py-0.5 rounded">{match.id}</span>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${match.status === 'LIVE' ? 'bg-kb-green/20 text-kb-green' : 'bg-kb-muted/20 text-kb-muted'}`}>
                          {match.status}
                        </span>
                      </div>
                      <p className="text-xs text-kb-muted">
                        Score: <span className="text-kb-text font-mono">{match.currentScore}/{match.currentWickets}</span>
                        {' · '}Overs: <span className="text-kb-text font-mono">{match.currentOver}</span>
                        {' · '}Innings: <span className="text-kb-text font-mono">{match.currentInnings}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Link
                        href={`/matches/${match.id}`}
                        className="btn-ghost text-xs px-3 py-1.5"
                      >
                        View
                      </Link>
                      <button
                        onClick={() => toggleSimulator(match.id, running)}
                        className={`text-xs font-semibold px-3 py-1.5 rounded transition-colors ${
                          running
                            ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30'
                            : 'bg-kb-green/20 text-kb-green hover:bg-kb-green/30'
                        }`}
                      >
                        {running ? '⏹ Stop' : '▶ Start'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

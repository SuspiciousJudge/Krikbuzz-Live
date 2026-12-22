import Link from 'next/link';

export default function NotFound() {
  return (
    <main
      className="min-h-screen flex items-center justify-center p-6"
      style={{ background: 'var(--kb-bg)' }}
    >
      <div className="text-center space-y-5">
        <div className="text-6xl">🏏</div>
        <div>
          <h1 className="text-2xl font-black text-kb-text">Page not found</h1>
          <p className="text-kb-muted mt-1">That delivery went wide of the stumps.</p>
        </div>
        <Link href="/" className="btn-primary inline-flex">Back to home</Link>
      </div>
    </main>
  );
}

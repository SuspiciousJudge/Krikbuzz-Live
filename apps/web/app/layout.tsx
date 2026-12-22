import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: 'Krikbuzz Live — Real-Time Cricket',
  description: 'Follow live cricket matches with ball-by-ball commentary, predictions, and AI analysis',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: '#06091a',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className="min-h-screen antialiased"
        style={{ background: 'var(--kb-bg)', color: 'var(--kb-text)' }}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

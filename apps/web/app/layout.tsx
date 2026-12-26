import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from './providers';
import { PwaSetup } from '../components/PwaSetup';

export const metadata: Metadata = {
  title: 'Krikbuzz Live — Real-Time Cricket',
  description: 'Follow live cricket matches with ball-by-ball commentary, predictions, AI analysis and fan chat',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'KrikBuzz',
  },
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
      <head>
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/icon.svg" />
      </head>
      <body
        className="min-h-screen antialiased"
        style={{ background: 'var(--kb-bg)', color: 'var(--kb-text)' }}
      >
        <PwaSetup />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

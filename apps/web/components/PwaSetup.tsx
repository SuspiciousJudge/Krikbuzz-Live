'use client';

import { useEffect } from 'react';

export function PwaSetup() {
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .catch((err) => console.error('[SW] Registration failed:', err));
    }
  }, []);
  return null;
}

import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './hooks/**/*.{js,ts,jsx,tsx}',
    './lib/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        kb: {
          bg:       '#06091a',
          surface:  '#0d1326',
          panel:    '#101a30',
          border:   '#1c2b48',
          text:     '#e2e8f7',
          muted:    '#4a5878',
          green:    '#16c784',
          'green-dim': '#0e9b63',
          blue:     '#4080ff',
          amber:    '#f59e0b',
          red:      '#ef4444',
          purple:   '#a855f7',
        },
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Consolas', 'monospace'],
      },
      animation: {
        'live-pulse':  'live-pulse 2s ease-in-out infinite',
        'score-pop':   'score-pop 0.35s cubic-bezier(0.34,1.56,0.64,1)',
        'ball-enter':  'ball-enter 0.3s cubic-bezier(0.34,1.56,0.64,1)',
        'slide-up':    'slide-up 0.25s ease-out',
        'slide-in':    'slide-in 0.3s ease-out',
        'fade-in':     'fade-in 0.2s ease-out',
        'shimmer':     'shimmer 1.6s linear infinite',
        'flash-red':   'flash-red 0.6s ease-out forwards',
        'flash-purple':'flash-purple 0.6s ease-out forwards',
        'flash-blue':  'flash-blue 0.6s ease-out forwards',
        'wiggle':      'wiggle 0.4s ease-out',
      },
      keyframes: {
        'live-pulse': {
          '0%,100%': { opacity: '1', transform: 'scale(1)' },
          '50%':     { opacity: '0.3', transform: 'scale(0.75)' },
        },
        'score-pop': {
          '0%':   { transform: 'scale(1)' },
          '50%':  { transform: 'scale(1.12)' },
          '100%': { transform: 'scale(1)' },
        },
        'ball-enter': {
          '0%':   { transform: 'scale(0) rotate(-15deg)', opacity: '0' },
          '60%':  { transform: 'scale(1.2) rotate(5deg)', opacity: '1' },
          '100%': { transform: 'scale(1) rotate(0deg)', opacity: '1' },
        },
        'slide-up': {
          from: { transform: 'translateY(10px)', opacity: '0' },
          to:   { transform: 'translateY(0)',    opacity: '1' },
        },
        'slide-in': {
          from: { transform: 'translateY(-8px)', opacity: '0' },
          to:   { transform: 'translateY(0)',    opacity: '1' },
        },
        'fade-in': {
          from: { opacity: '0' },
          to:   { opacity: '1' },
        },
        'shimmer': {
          '0%':   { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        'flash-red': {
          '0%':   { color: '#f87171' },
          '100%': { color: '#e2e8f7' },
        },
        'flash-purple': {
          '0%':   { color: '#c084fc' },
          '100%': { color: '#e2e8f7' },
        },
        'flash-blue': {
          '0%':   { color: '#60a5fa' },
          '100%': { color: '#e2e8f7' },
        },
        'wiggle': {
          '0%,100%': { transform: 'rotate(0deg)' },
          '25%':     { transform: 'rotate(-3deg)' },
          '75%':     { transform: 'rotate(3deg)' },
        },
      },
    },
  },
  plugins: [],
};

export default config;

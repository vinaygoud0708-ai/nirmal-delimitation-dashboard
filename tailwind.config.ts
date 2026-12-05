import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#070c16',
          900: '#0b1220',
          800: '#111b2e',
          700: '#1a2740',
          600: '#263653',
          500: '#3b4c6b',
          400: '#657491',
          300: '#98a3b8',
          200: '#c9d0dc',
          100: '#edf0f5',
          50: '#f7f8fb',
        },
        gold: {
          500: '#d6a93b',
          400: '#e7bf5a',
          300: '#f2d27a',
        },
        teal: {
          500: '#0f766e',
          400: '#14b8a6',
        },
      },
      fontFamily: {
        sans: ['Inter Variable', 'Inter', 'system-ui', 'sans-serif'],
        display: ['Manrope Variable', 'Manrope', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(7, 12, 22, 0.04), 0 12px 30px -18px rgba(7, 12, 22, 0.22)',
        lift: '0 18px 50px -24px rgba(7, 12, 22, 0.4)',
        inset: 'inset 0 1px 0 rgba(255,255,255,0.08)',
      },
    },
  },
  plugins: [],
} satisfies Config

/** @type {import('tailwindcss').Config} */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        burgundy: { DEFAULT: v('burgundy'), dark: v('burgundy-dark') },
        soft: v('soft-pink'),
        blush: v('blush'),
        cream: v('cream'),
        canvas: v('canvas'),
        surface: v('surface'),
        ink: v('ink'),
        muted: v('muted'),
        line: v('line'),
        sage: v('sage'),
        peach: v('peach'),
        danger: v('danger'),
        income: v('income'),
        expense: v('expense'),
        lilac: v('lilac'),
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 1px 2px rgb(56 42 48 / 0.04), 0 4px 16px rgb(128 15 53 / 0.05)',
        lift: '0 2px 4px rgb(56 42 48 / 0.05), 0 12px 32px rgb(128 15 53 / 0.09)',
      },
      borderRadius: { xl2: '1.25rem' },
      keyframes: {
        'fade-up': { '0%': { opacity: 0, transform: 'translateY(6px)' }, '100%': { opacity: 1, transform: 'none' } },
        pop: { '0%': { transform: 'scale(.6)', opacity: 0 }, '60%': { transform: 'scale(1.08)', opacity: 1 }, '100%': { transform: 'scale(1)' } },
        heartbeat: { '0%,100%': { transform: 'scale(1)' }, '15%': { transform: 'scale(1.25)' }, '30%': { transform: 'scale(1)' }, '45%': { transform: 'scale(1.18)' } },
        drift: { '0%,100%': { transform: 'translateY(0) rotate(0)' }, '50%': { transform: 'translateY(-8px) rotate(8deg)' } },
        float: { '0%': { transform: 'translateY(0) rotate(0)', opacity: 1 }, '100%': { transform: 'translateY(-120vh) rotate(540deg)', opacity: 0 } },
      },
      animation: {
        'fade-up': 'fade-up .35s ease-out both',
        pop: 'pop .5s cubic-bezier(.2,.9,.3,1.3) both',
        heartbeat: 'heartbeat 2.4s ease-in-out infinite',
        drift: 'drift 5s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

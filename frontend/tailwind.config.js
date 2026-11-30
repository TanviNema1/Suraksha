/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      keyframes: {
        alertFlash: {
          '0%, 100%': { backgroundColor: 'rgba(185, 28, 28, 0.96)' },
          '50%': { backgroundColor: 'rgba(220, 38, 38, 0.85)' },
        },
        slideInTop: {
          '0%': { opacity: '0', transform: 'translateY(-12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'alert-flash': 'alertFlash 1s ease-in-out infinite',
        'slide-in': 'slideInTop 0.25s ease-out',
      },
    },
  },
  plugins: [],
}

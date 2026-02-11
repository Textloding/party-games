/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'squid-pink': '#ED1B76',
        'squid-dark': '#1a1a2e',
        'squid-teal': '#16213e',
        'squid-green': '#0f3460',
      },
      fontFamily: {
        'game': ['Noto Sans SC', 'sans-serif'],
      }
    },
  },
  plugins: [],
}

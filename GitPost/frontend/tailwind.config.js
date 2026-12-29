/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          dark: '#2D1E5F',
          indigo: '#4B3494',
          primary: '#5B3CC4',
          chart: '#7047E8',
          soft: '#EDE9FE',
          canvas: '#F5F6FA',
          ink: '#1E1B4B',
          muted: '#6B6A88',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        card: '0 2px 12px rgba(45, 30, 95, 0.05), 0 1px 3px rgba(45, 30, 95, 0.03)',
        'card-hover': '0 6px 20px rgba(45, 30, 95, 0.09)',
      },
    },
  },
  plugins: [],
};

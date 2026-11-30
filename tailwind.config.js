/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class', '[data-theme="staff-dark"]'],
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        kid: {
          bg: '#FFF8EE',
          surface: '#FFFFFF',
          ink: '#2B2A4C',
          primary: '#FF6B57',
          'primary-pressed': '#E5472E',
          teal: '#19B5A5',
          sun: '#FFC93C',
          violet: '#7C5CFF',
          success: '#34C77B',
          'gentle-error': '#FF8FA3',
        },
        staff: {
          bg: '#F6F7FB',
          surface: '#FFFFFF',
          ink: '#1F2340',
          border: '#E5E7EB',
          primary: '#4F46E5',
          accent: '#0EA5A4',
          success: '#16A34A',
          warning: '#F59E0B',
          danger: '#DC2626',
          dark: {
            bg: '#0F1226',
            surface: '#181B34',
            ink: '#E8E9F5',
            border: '#2A2E4E',
          }
        }
      },
      fontFamily: {
        kid: ['"Baloo Bhaijaan 2"', 'cursive', 'sans-serif'],
        staff: ['Cairo', 'sans-serif'],
      },
      borderRadius: {
        kid: '24px',
        staff: '12px',
      },
      boxShadow: {
        kid: '0 6px 0 rgba(0, 0, 0, 0.1)',
        'kid-pressed': '0 2px 0 rgba(0, 0, 0, 0.1)',
      }
    },
  },
  plugins: [
    require('tailwindcss-rtl'),
  ],
};

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        sr: {
          navy: '#0F2747',
          'navy-light': '#193760',
          blue: '#0B66B2',
          'blue-dark': '#084E8A',
          amber: '#F5A200',
          ink: '#17233A',
          muted: '#5A6678',
          soft: '#F2F5F9',
          tint: '#DCEBF8',
          line: '#E1E7EF',
        },
      },
    },
  },
  plugins: [],
};

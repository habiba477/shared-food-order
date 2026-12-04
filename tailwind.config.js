
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./App.{js,jsx,ts,tsx}",
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        akeela: {
          background: '#F7F5F2',
          surface: '#FFFFFF',
          primary: '#C2410C',
          tint: '#FFEDD5',
          text: '#1F2933',
          muted: '#5B6470',
          border: '#E5E7EB',
          success: '#15803D',
          danger: '#B91C1C',
        },
      },
    },
  },
  plugins: [],
};

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        primary: "#134E35",
        "primary-dark": "#0F3E2A",
        secondary: "#22C55E",
        background: "#F8FAF7",
        ink: "#0F172A",
        muted: "#64748B",
        line: "#E7E3D8",
        amber: "#F59E0B",
        cream: "#FAF8F5",
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Noto Sans Tamil"', '"Segoe UI"', "sans-serif"],
      },
      boxShadow: {
        card: "0 2px 6px -1px rgba(19,78,53,.04), 0 1px 4px -1px rgba(19,78,53,.02)",
        lift: "0 8px 20px -3px rgba(19,78,53,.08), 0 4px 8px -2px rgba(19,78,53,.04)",
      },
    },
  },
  plugins: [],
};

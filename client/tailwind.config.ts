import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      screens: {
        "mobile-portrait": { raw: "(orientation: portrait) and (max-width: 767px)" },
        "mobile-landscape": { raw: "(orientation: landscape) and (max-height: 520px)" },
      },
      colors: {
        // RummyGo restrained palette (single brass accent, deep felt, warm ink)
        canvas: "#101512",
        surface: {
          DEFAULT: "#161D18",
          raised: "#1C2420",
          high: "#222B26",
        },
        // Flat numbered aliases used across the component layer
        "surface-2": "#1C2420",
        "surface-3": "#222B26",
        "line-strong": "rgba(234, 230, 217, 0.18)",
        ink: {
          DEFAULT: "#EAE6D9",
          muted: "#A3A08E",
        },
        line: "rgba(234, 230, 217, 0.10)",
        brass: {
          bright: "#DCC07A",
          DEFAULT: "#C8A24E",
          deep: "#8F7032",
        },
        felt: {
          center: "#1B4630",
          DEFAULT: "#143222",
          edge: "#0F2418",
        },
        sage: {
          bright: "#8FC39B",
          DEFAULT: "#4E8A5F",
          deep: "#2C5A3B",
        },
        clay: {
          bright: "#CE8B74",
          DEFAULT: "#B6543E",
          deep: "#7E3526",
        },
        steel: {
          bright: "#9DB4CC",
          DEFAULT: "#6E8CA8",
          deep: "#3F5468",
        },
        table: {
          light: "#1B4630",
          DEFAULT: "#143222",
          dark: "#0F2418",
        },
        gold: {
          light: "#DCC07A",
          DEFAULT: "#C8A24E",
          dark: "#8F7032",
        },
      },
      fontFamily: {
        display: ["Fraunces", "Georgia", "serif"],
        sans: ["Public Sans", "system-ui", "sans-serif"],
      },
      borderRadius: {
        xl: "0.5rem",
        "2xl": "0.5rem",
        "3xl": "0.625rem",
      },
    },
  },
  plugins: [],
};

export default config;

import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "rgb(var(--nx-canvas) / <alpha-value>)",
        surface: "rgb(var(--nx-surface) / <alpha-value>)",
        "surface-muted": "rgb(var(--nx-surface-muted) / <alpha-value>)",
        border: "rgb(var(--nx-border) / <alpha-value>)",
        ink: "rgb(var(--nx-ink) / <alpha-value>)",
        "ink-muted": "rgb(var(--nx-ink-muted) / <alpha-value>)",
        accent: "rgb(var(--nx-accent) / <alpha-value>)",
        "accent-teal": "rgb(var(--nx-teal) / <alpha-value>)",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;

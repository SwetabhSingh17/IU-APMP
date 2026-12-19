import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./client/index.html", "./client/src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 4px)",
        sm: "calc(var(--radius) - 8px)",
        xl: "1.75rem",
        "2xl": "2rem",
        "3xl": "1.5rem",
        hero: "3rem",
      },
      colors: {
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        md: {
          surface: "rgb(var(--md-surface-rgb) / <alpha-value>)",
          "on-surface": "rgb(var(--md-on-surface-rgb) / <alpha-value>)",
          "on-surface-variant": "rgb(var(--md-on-surface-variant-rgb) / <alpha-value>)",
          "on-background": "rgb(var(--md-on-surface-rgb) / <alpha-value>)",
          primary: "rgb(var(--md-primary-rgb) / <alpha-value>)",
          "on-primary": "rgb(var(--md-on-primary-rgb) / <alpha-value>)",
          "primary-container": "rgb(var(--md-primary-container-rgb) / <alpha-value>)",
          "on-primary-container": "rgb(var(--md-on-primary-container-rgb) / <alpha-value>)",
          secondary: "rgb(var(--md-secondary-container-rgb) / <alpha-value>)",
          "secondary-container": "rgb(var(--md-secondary-container-rgb) / <alpha-value>)",
          "on-secondary-container": "rgb(var(--md-on-secondary-container-rgb) / <alpha-value>)",
          tertiary: "rgb(var(--md-tertiary-rgb) / <alpha-value>)",
          "on-tertiary": "rgb(var(--md-on-tertiary-rgb) / <alpha-value>)",
          "tertiary-container": "rgb(var(--md-tertiary-container-rgb) / <alpha-value>)",
          "on-tertiary-container": "rgb(var(--md-on-tertiary-container-rgb) / <alpha-value>)",
          "surface-container": "rgb(var(--md-surface-container-rgb) / <alpha-value>)",
          "surface-container-low": "rgb(var(--md-surface-container-low-rgb) / <alpha-value>)",
          "surface-container-high": "rgb(var(--md-surface-container-high-rgb) / <alpha-value>)",
          "surface-container-highest": "rgb(var(--md-surface-container-highest-rgb) / <alpha-value>)",
          "surface-variant": "rgb(var(--md-surface-container-low-rgb) / <alpha-value>)",
          outline: "rgb(var(--md-outline-rgb) / <alpha-value>)",
          "outline-variant": "rgb(var(--md-outline-variant-rgb) / <alpha-value>)",
          border: "rgb(var(--md-outline-rgb) / <alpha-value>)",
          error: "rgb(var(--md-error-rgb) / <alpha-value>)",
          "on-error": "rgb(var(--md-on-error-rgb) / <alpha-value>)",
          "error-container": "rgb(var(--md-error-container-rgb) / <alpha-value>)",
          "on-error-container": "rgb(var(--md-on-error-container-rgb) / <alpha-value>)",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        chart: {
          "1": "hsl(var(--chart-1))",
          "2": "hsl(var(--chart-2))",
          "3": "hsl(var(--chart-3))",
          "4": "hsl(var(--chart-4))",
          "5": "hsl(var(--chart-5))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
      },
      transitionTimingFunction: {
        md: "cubic-bezier(0.2, 0, 0, 1)",
      },
      keyframes: {
        "accordion-down": {
          from: {
            height: "0",
          },
          to: {
            height: "var(--radix-accordion-content-height)",
          },
        },
        "accordion-up": {
          from: {
            height: "var(--radix-accordion-content-height)",
          },
          to: {
            height: "0",
          },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
      fontFamily: {
        sans: ["Roboto", "system-ui", "sans-serif"],
        display: ["Roboto", "system-ui", "sans-serif"],
        rounded: ["Roboto", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
    },
  },
  plugins: [require("tailwindcss-animate"), require("@tailwindcss/typography")],
} satisfies Config;

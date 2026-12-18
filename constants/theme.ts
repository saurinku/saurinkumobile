/**
 * Design tokens mirroring the web app's brand (SaurinkuData):
 * dark near-black base, emerald→teal gradient accents.
 */
export const theme = {
  colors: {
    background: "#05080d",
    card: "#0d1520",
    cardElevated: "#111b29",
    border: "#1c2938",
    text: "#f1f5f9",
    textMuted: "#94a3b8",
    textFaint: "#64748b",
    primary: "#34d399",
    primaryDark: "#10b981",
    secondary: "#22d3ee",
    danger: "#ef4444",
    warning: "#f59e0b",
    success: "#10b981",
    tabInactive: "#64748b",
    overlay: "rgba(5, 8, 13, 0.7)",
    // Status colors
    successBg: "rgba(16, 185, 129, 0.12)",
    successBorder: "rgba(16, 185, 129, 0.35)",
    dangerBg: "rgba(239, 68, 68, 0.12)",
    dangerBorder: "rgba(239, 68, 68, 0.35)",
    warningBg: "rgba(245, 158, 11, 0.12)",
    warningBorder: "rgba(245, 158, 11, 0.35)",
  },
  radius: {
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    full: 9999,
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    xxl: 32,
  },
} as const;

export type Theme = typeof theme;

/**
 * FoodScan soft-utility theme — airy neutrals (Cal AI / Fixtured / Calm refs),
 * with restrained FoodScan green used only for primary actions.
 */
export const THEME = {
  /** Primary green for buttons, active tab, heroes */
  primary: "#15803d",
  /** Accent green for icons / links */
  primaryBright: "#16a34a",
  /** Darker green for pressed states */
  primaryDark: "#166534",
  /** Soft light-gray page canvas */
  bgLight: "#f2f2f2",
  /** Near-white page top */
  bgLightTop: "#f7f7f7",
  /** Floating white cards / header */
  cardLight: "#ffffff",
  /** Near-black for primary text */
  darkGrey: "#111111",
  /** Secondary labels */
  mutedGrey: "#8e8e93",
  /** Hairline only — prefer shadow separation */
  borderLight: "#ebebeb",
  /** Soft green wash */
  primaryLight: "rgba(21, 128, 61, 0.10)",
  /** Calm-like deep charcoal */
  darkBg: "#111111",
  darkCard: "#1c1c1e",
  borderDark: "#2c2c2e",
  white: "#ffffff",
  /** Soft card lift (Cal AI style) */
  shadowCard: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 3,
  },
  /** Soft button lift — no green glow */
  shadowButton: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 2,
  },
} as const;

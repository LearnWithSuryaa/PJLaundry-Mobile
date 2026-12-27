export const COLORS = {
  // Brand Colors (Logo Palette: Biru Air, Krem Mentega, Persik Muda)
  brandBlue: "#6CB5F0",
  brandBlueDark: "#2476BC",
  brandBlueSoft: "#EAF5FF",
  brandYellow: "#F5EAA8",
  brandOrange: "#F7CE9A",
  brandOrangeSoft: "#FFF4E5",

  // Light Theme Surfaces & Backgrounds (Fresh Sky-Blue Canvas + Unified Blue Chrome)
  bgPrimary: "#EBF4FC",
  surfacePrimary: "#FFFFFF",
  surfaceCard: "#FFFFFF",
  surfaceSecondary: "#E2EFFA",
  surfaceTintedBlue: "#E3F2FD",
  surfaceTintedWarm: "#FDF6E7",
  borderDefault: "rgba(36, 118, 188, 0.14)",
  borderGlass: "rgba(108, 181, 240, 0.42)",
  chromeSurface: "rgba(212, 235, 253, 0.9)",
  chromeBorder: "rgba(108, 181, 240, 0.45)",
  glassSurface: "rgba(212, 235, 253, 0.9)",
  glassBorder: "rgba(108, 181, 240, 0.45)",
  glassHighlight: "rgba(255, 255, 255, 0.78)",

  // Text Hierarchy
  textPrimary: "#172033",
  textSecondary: "#64748B",
  textDisabled: "#94A3B8",
  textOnAccent: "#FFFFFF",
  textOnWarm: "#78350F", // Dark text on warm yellow/orange backgrounds for WCAG AA

  // Semantics
  success: "#16845B",
  successSurface: "#E8F7EF",
  warning: "#A86408",
  warningSurface: "#FFF4D8",
  error: "#C93636",
  errorSurface: "#FDECEC",
  information: "#2476BC",
  informationSurface: "#EAF5FF",
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  "2xl": 32,
  hero: 44,
} as const;

export const RADIUS = {
  sm: 8,
  input: 12,
  button: 14,
  card: 16,
  full: 9999,
} as const;

export const TOUCH_TARGET = {
  min: 48,
} as const;

export const LAYOUT = {
  screenPadding: 20,
  controlHeight: 52,
  headerHeight: 64,
} as const;

export const SHADOWS = {
  subtle: {
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  card: {
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
    elevation: 3,
  },
  modal: {
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 8,
  },
} as const;

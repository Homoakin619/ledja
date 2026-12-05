/**
 * Ledja Design System v1.1 Tokens
 * Strict adherence to DESIGN.md
 */

export const V1_COLORS = {
  ink: '#0B1B33',
  primary: '#1B4DB1',
  primaryHover: '#143A85',
  primaryTint: '#EAF0FB',
  positive: '#0F7B5F',
  negative: '#B42318',
  caution: '#B54708',
  canvas: '#F5F7FA',
  surface: '#FFFFFF',
  border: '#E3E8EF',
  borderStrong: '#C9D1DC',
  muted: '#5B6779',
} as const;

/**
 * Sequential chart palette strictly defined in §Colour tokens:
 * primary, #7A9BDB, #0F7B5F, #B54708, #5B6779 in that order.
 */
export const V1_CHART_COLORS = [
  '#1B4DB1', // primary
  '#7A9BDB',
  '#0F7B5F', // positive
  '#B54708', // caution
  '#5B6779', // muted
] as const;

export const V1_RADIUS = {
  button: '6px',
  input: '6px',
  card: '8px',
  pill: '999px',
} as const;

export const V1_SHADOW = {
  none: 'none',
  overlay: '0 8px 24px rgba(11, 27, 51, 0.12)',
} as const;

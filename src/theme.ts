// Colors and spacing from the design canvas ("Card scanner app screens").

export const colors = {
  background: '#0B0C10',
  surface: '#15171D',
  surfaceRaised: '#1A1C23',
  surfaceSunken: '#0F1116',
  border: '#23262F',
  borderStrong: '#2E313A',
  text: '#F4F4F6',
  textSoft: '#C9CCD4',
  textMuted: '#9CA0AB',
  accent: '#FFC93C',
  onAccent: '#14120A',
  accentWash: '#2A1F0A',
  accentCard: '#1E1A0E',
  accentBorder: '#4A3A10',
  positive: '#4ADE80',
} as const;

export const radius = { sm: 10, md: 14, lg: 18, xl: 24 } as const;

export const type = {
  title: { fontSize: 26, fontWeight: '700' as const, letterSpacing: -0.5, color: colors.text },
  heading: { fontSize: 22, fontWeight: '700' as const, color: colors.text },
  body: { fontSize: 14, color: colors.text },
  small: { fontSize: 12, color: colors.textMuted },
};

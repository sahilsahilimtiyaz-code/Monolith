import type { ThemeId } from '../types/monolith';

export interface ThemePalette {
  id: ThemeId;
  name: string;
  subtitle: string;
  scheme: 'dark' | 'light';
  bgCanvas: string;
  bgHeader: string;
  bgCard: string;
  bgInset: string;
  bgElevated: string;
  bgElevatedHover: string;
  borderSubtle: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentHover: string;
  accentText: string;
  accentContrast: string;
  accentRgb: string;
  neutralRgb: string;
  successRgb: string;
  successText: string;
  dangerRgb: string;
  dangerText: string;
  cardShadow: string;
}

export const MONOLITH_THEMES: ThemePalette[] = [
  {
    id: 'obsidian-amber',
    name: 'Obsidian Amber',
    subtitle: 'OLED Black · Electric Amber',
    scheme: 'dark',
    bgCanvas: '#050507',
    bgHeader: 'rgba(5, 5, 7, 0.90)',
    bgCard: '#0F1014',
    bgInset: '#050507',
    bgElevated: 'rgba(255, 255, 255, 0.035)',
    bgElevatedHover: 'rgba(255, 255, 255, 0.08)',
    borderSubtle: 'rgba(255, 255, 255, 0.08)',
    borderStrong: 'rgba(255, 255, 255, 0.16)',
    textPrimary: '#FAFAFA',
    textSecondary: '#A1A1AA',
    textMuted: '#71717A',
    accent: '#F59E0B',
    accentHover: '#FBBF24',
    accentText: '#FBBF24',
    accentContrast: '#050507',
    accentRgb: '245, 158, 11',
    neutralRgb: '255, 255, 255',
    successRgb: '16, 185, 129',
    successText: '#34D399',
    dangerRgb: '239, 68, 68',
    dangerText: '#F87171',
    cardShadow:
      'inset 0 1px 0 rgba(255, 255, 255, 0.05), 0 16px 40px -24px rgba(0, 0, 0, 0.85)',
  },
  {
    id: 'carbon-emerald',
    name: 'Carbon Emerald',
    subtitle: 'Deep Slate · Precision Emerald',
    scheme: 'dark',
    bgCanvas: '#050706',
    bgHeader: 'rgba(5, 7, 6, 0.90)',
    bgCard: '#0B100D',
    bgInset: '#050706',
    bgElevated: 'rgba(255, 255, 255, 0.035)',
    bgElevatedHover: 'rgba(255, 255, 255, 0.08)',
    borderSubtle: 'rgba(255, 255, 255, 0.08)',
    borderStrong: 'rgba(255, 255, 255, 0.16)',
    textPrimary: '#F7FAF8',
    textSecondary: '#9CA8A1',
    textMuted: '#6D7A73',
    accent: '#10B981',
    accentHover: '#34D399',
    accentText: '#34D399',
    accentContrast: '#04120C',
    accentRgb: '16, 185, 129',
    neutralRgb: '255, 255, 255',
    successRgb: '16, 185, 129',
    successText: '#34D399',
    dangerRgb: '239, 68, 68',
    dangerText: '#F87171',
    cardShadow:
      'inset 0 1px 0 rgba(255, 255, 255, 0.05), 0 16px 40px -24px rgba(0, 0, 0, 0.85)',
  },
  {
    id: 'midnight-cobalt',
    name: 'Midnight Cobalt',
    subtitle: 'Nocturne · Ice Cobalt',
    scheme: 'dark',
    bgCanvas: '#05070B',
    bgHeader: 'rgba(5, 7, 11, 0.90)',
    bgCard: '#0C1018',
    bgInset: '#05070B',
    bgElevated: 'rgba(255, 255, 255, 0.04)',
    bgElevatedHover: 'rgba(255, 255, 255, 0.09)',
    borderSubtle: 'rgba(255, 255, 255, 0.085)',
    borderStrong: 'rgba(255, 255, 255, 0.17)',
    textPrimary: '#F5F8FF',
    textSecondary: '#9BA5B8',
    textMuted: '#6B768A',
    accent: '#38BDF8',
    accentHover: '#7DD3FC',
    accentText: '#7DD3FC',
    accentContrast: '#04101A',
    accentRgb: '56, 189, 248',
    neutralRgb: '255, 255, 255',
    successRgb: '16, 185, 129',
    successText: '#34D399',
    dangerRgb: '239, 68, 68',
    dangerText: '#F87171',
    cardShadow:
      'inset 0 1px 0 rgba(255, 255, 255, 0.05), 0 16px 40px -24px rgba(0, 0, 0, 0.85)',
  },
  {
    id: 'titanium-rose',
    name: 'Titanium Rose',
    subtitle: 'Warm Graphite · Copper Rose',
    scheme: 'dark',
    bgCanvas: '#070506',
    bgHeader: 'rgba(7, 5, 6, 0.90)',
    bgCard: '#120E10',
    bgInset: '#070506',
    bgElevated: 'rgba(255, 255, 255, 0.035)',
    bgElevatedHover: 'rgba(255, 255, 255, 0.08)',
    borderSubtle: 'rgba(255, 255, 255, 0.085)',
    borderStrong: 'rgba(255, 255, 255, 0.16)',
    textPrimary: '#FAF7F8',
    textSecondary: '#AC9FA4',
    textMuted: '#786D71',
    accent: '#FB7185',
    accentHover: '#FDA4AF',
    accentText: '#FDA4AF',
    accentContrast: '#1A060A',
    accentRgb: '251, 113, 133',
    neutralRgb: '255, 255, 255',
    successRgb: '16, 185, 129',
    successText: '#34D399',
    dangerRgb: '239, 68, 68',
    dangerText: '#F87171',
    cardShadow:
      'inset 0 1px 0 rgba(255, 255, 255, 0.05), 0 16px 40px -24px rgba(0, 0, 0, 0.85)',
  },
  {
    id: 'alabaster-daylight',
    name: 'Alabaster Daylight',
    subtitle: 'Warm Paper · Burnished Amber',
    scheme: 'light',
    bgCanvas: '#F3F2EE',
    bgHeader: 'rgba(243, 242, 238, 0.90)',
    bgCard: '#FFFFFF',
    bgInset: '#ECEAE3',
    bgElevated: 'rgba(17, 17, 20, 0.04)',
    bgElevatedHover: 'rgba(17, 17, 20, 0.08)',
    borderSubtle: 'rgba(17, 17, 20, 0.10)',
    borderStrong: 'rgba(17, 17, 20, 0.18)',
    textPrimary: '#111114',
    textSecondary: '#52525B',
    textMuted: '#71717A',
    accent: '#D97706',
    accentHover: '#B45309',
    accentText: '#B45309',
    accentContrast: '#FFFFFF',
    accentRgb: '217, 119, 6',
    neutralRgb: '17, 17, 20',
    successRgb: '5, 150, 105',
    successText: '#047857',
    dangerRgb: '220, 38, 38',
    dangerText: '#DC2626',
    cardShadow:
      '0 1px 2px rgba(17, 17, 20, 0.04), 0 16px 32px -24px rgba(17, 17, 20, 0.14)',
  },
];

export const DEFAULT_THEME_ID: ThemeId = 'obsidian-amber';

export function getThemeById(themeId?: string | null): ThemePalette {
  return (
    MONOLITH_THEMES.find((t) => t.id === themeId) ?? MONOLITH_THEMES[0]
  );
}

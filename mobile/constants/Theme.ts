import type { AppVibe } from '@/lib/i18n';

export interface AppTheme {
  bgMain: string;
  bgCard: string;
  bgStrip: string;
  bgInput: string;
  teal: string;
  tealLight: string;
  textMain: string;
  textMuted: string;
  danger: string;
  dangerBg: string;
  warning: string;
  warningBg: string;
  border: string;
  // Extended accent tokens for themed chrome (header, tab bar, badges)
  headerBg: string;
  tabBarBg: string;
  tabBarActiveText: string;
  tabBarInactiveText: string;
  tabBarActivePill: string;
  accentGold: string;
  gopuramTeal: string;
  rickshawYellow: string;
  sareeMaroon: string;
}

export const Theme: AppTheme = {
  bgMain: '#FAF4E8',
  bgCard: '#FFFFFF',
  bgStrip: '#FBE6C2',
  bgInput: '#F5E5CC',
  teal: '#1D5B63',
  tealLight: '#DDF0F2',
  textMain: '#181411',
  textMuted: '#57473C',
  danger: '#B91C1C',
  dangerBg: '#FEF2F2',
  warning: '#92400E',
  warningBg: '#FEF3C7',
  border: 'rgba(29, 91, 99, 0.24)',
  headerBg: '#FFF8EC',
  tabBarBg: '#16383E',
  tabBarActiveText: '#FBBF24',
  tabBarInactiveText: '#CBE2E5',
  tabBarActivePill: '#266972',
  accentGold: '#D97706',
  gopuramTeal: '#1D5B63',
  rickshawYellow: '#FACC15',
  sareeMaroon: '#9D174D',
};

/**
 * Madurai Comedy theme inspired by:
 * - Meenakshi Amman Gopuram (temple sandstone, vermilion, peacock teal, gold)
 * - Madurai Sungudi Saree (deep kumkum maroon/magenta & lotus pink)
 * - Madurai Auto Rickshaw (iconic black & bright yellow)
 */
export const MaduraiTheme: AppTheme = {
  bgMain: '#FFF8E6',
  bgCard: '#FFFFFF',
  bgStrip: '#FFE49E',
  bgInput: '#FDF0CC',
  teal: '#9D174D',
  tealLight: '#FCE7F3',
  textMain: '#1E120D',
  textMuted: '#6B3F2A',
  danger: '#B91C1C',
  dangerBg: '#FEE2E2',
  warning: '#92400E',
  warningBg: '#FDE68A',
  border: 'rgba(157, 23, 77, 0.26)',
  headerBg: '#FFF3D1',
  tabBarBg: '#1F1612',
  tabBarActiveText: '#FACC15',
  tabBarInactiveText: '#FDE68A',
  tabBarActivePill: '#9D174D',
  accentGold: '#EAB308',
  gopuramTeal: '#0F766E',
  rickshawYellow: '#FACC15',
  sareeMaroon: '#9D174D',
};

export function getAppTheme(vibe: AppVibe): AppTheme {
  return vibe === 'madurai' ? MaduraiTheme : Theme;
}

export const Fonts = {
  regular: 'NunitoSans_400Regular',
  medium: 'NunitoSans_600SemiBold',
  semibold: 'NunitoSans_600SemiBold',
  bold: 'NunitoSans_700Bold',
  heading: 'BarlowCondensed_700Bold',
  headingBold: 'BarlowCondensed_800ExtraBold',
} as const;

export const HoverShadow = {
  shadowColor: '#1E120D',
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.18,
  shadowRadius: 8,
  elevation: 5,
} as const;

export const SoftShadow = {
  shadowColor: '#1E120D',
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.1,
  shadowRadius: 5,
  elevation: 3,
} as const;

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { getSetting, setSetting } from '../db/database';

// Editorial design system: warm paper + ink, one orange accent,
// Manrope display type with JetBrains Mono figures (switchable), Inter for UI text.

const light = {
  bg: '#F2EEE6',
  surface: '#FAF8F3',
  surfaceAlt: '#E8E3D9',
  border: '#DAD3C6',
  text: '#151412',
  textMuted: '#6E695F',
  textFaint: '#A49E92',
  primary: '#151412', // ink: buttons, selected states
  primarySoft: '#E8E3D9',
  onPrimary: '#F7F4EE',
  accent: '#E4572E',
  accentSoft: '#F7DCD1',
  userBubble: '#151412',
  onUserBubble: '#F7F4EE',
  success: '#3E8A57',
  successSoft: '#D9EBDD',
  warning: '#C7821B',
  warningSoft: '#F5E6C8',
  danger: '#C2412D',
  dangerSoft: '#F4D6CF',
  shadow: '#3A2E1E',
};

const dark: typeof light = {
  bg: '#0F0E0D',
  surface: '#181715',
  surfaceAlt: '#23211E',
  border: '#2F2C28',
  text: '#EEE9E0',
  textMuted: '#9E988D',
  textFaint: '#615C54',
  primary: '#EEE9E0',
  primarySoft: '#23211E',
  onPrimary: '#0F0E0D',
  accent: '#F0693F',
  accentSoft: '#3A1E14',
  userBubble: '#EEE9E0',
  onUserBubble: '#0F0E0D',
  success: '#6CC18A',
  successSoft: '#17301F',
  warning: '#E6A23C',
  warningSoft: '#3A2A10',
  danger: '#EE6A55',
  dangerSoft: '#3B1712',
  shadow: '#000000',
};

export type Colors = typeof light;
export const palettes = { light, dark };

export const fonts = {
  display: 'InstrumentSerif_400Regular',
  displayItalic: 'InstrumentSerif_400Regular_Italic',
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
};

// Display typefaces the user can choose from (Settings → Typography).
// UI/body text always stays Inter; these only affect headlines, list titles
// and big numbers. `scale` normalises optical size against Instrument Serif,
// which is very condensed.
export type TypefaceId = 'serif' | 'fraunces' | 'space' | 'bricolage' | 'manrope';

export type Typeface = {
  id: TypefaceId;
  label: string;
  display: string; // headlines
  accent: string; // the *highlighted* word in headlines
  accentItalic: boolean;
  item: string; // note titles, model names
  number: string; // large figures
  scale: number;
  numberScale: number;
  tracking: number;
  numberTracking: number; // letter spacing for figures, relative to a 40pt size
  lineHeight: number;
};

export const TYPEFACES: Typeface[] = [
  {
    id: 'serif', label: 'Instrument Serif',
    display: 'InstrumentSerif_400Regular', accent: 'InstrumentSerif_400Regular_Italic', accentItalic: true,
    item: 'InstrumentSerif_400Regular', number: 'InstrumentSerif_400Regular',
    scale: 1, numberScale: 1, tracking: -0.4, numberTracking: -0.4, lineHeight: 1.05,
  },
  {
    id: 'fraunces', label: 'Fraunces',
    display: 'Fraunces_600SemiBold', accent: 'Fraunces_400Regular_Italic', accentItalic: true,
    item: 'Fraunces_600SemiBold', number: 'Fraunces_600SemiBold',
    scale: 0.8, numberScale: 0.8, tracking: -0.6, numberTracking: -0.6, lineHeight: 1.12,
  },
  {
    id: 'space', label: 'Space Grotesk',
    display: 'SpaceGrotesk_700Bold', accent: 'SpaceGrotesk_700Bold', accentItalic: false,
    item: 'SpaceGrotesk_500Medium', number: 'SpaceGrotesk_700Bold',
    scale: 0.78, numberScale: 0.8, tracking: -1, numberTracking: -1.5, lineHeight: 1.12,
  },
  {
    id: 'bricolage', label: 'Bricolage Grotesque',
    display: 'BricolageGrotesque_800ExtraBold', accent: 'BricolageGrotesque_800ExtraBold', accentItalic: false,
    item: 'BricolageGrotesque_600SemiBold', number: 'BricolageGrotesque_800ExtraBold',
    scale: 0.8, numberScale: 0.82, tracking: -1, numberTracking: -1.5, lineHeight: 1.08,
  },
  {
    id: 'manrope', label: 'Manrope + JetBrains Mono',
    display: 'Manrope_800ExtraBold', accent: 'Manrope_800ExtraBold', accentItalic: false,
    item: 'Manrope_700Bold', number: 'JetBrainsMono_700Bold',
    scale: 0.74, numberScale: 0.68, tracking: -0.8, numberTracking: -2, lineHeight: 1.15,
  },
];

export const radius = { sm: 8, md: 14, lg: 20, xl: 28, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };

export type ThemeMode = 'system' | 'light' | 'dark';

type ThemeCtx = {
  mode: ThemeMode;
  isDark: boolean;
  setMode: (m: ThemeMode) => void;
  typeface: Typeface;
  setTypeface: (id: TypefaceId) => void;
};

const Ctx = createContext<ThemeCtx | null>(null);

// Default chosen by the user after comparing all options on device.
export const DEFAULT_TYPEFACE: TypefaceId = 'manrope';

const findTypeface = (id: string | null) =>
  TYPEFACES.find((t) => t.id === id) ?? TYPEFACES.find((t) => t.id === DEFAULT_TYPEFACE)!;

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>(() => (getSetting('theme') as ThemeMode) ?? 'system');
  const [typeface, setTypefaceState] = useState<Typeface>(() => findTypeface(getSetting('typeface')));
  const isDark = mode === 'system' ? system === 'dark' : mode === 'dark';
  const setMode = useCallback((m: ThemeMode) => {
    setSetting('theme', m);
    setModeState(m);
  }, []);
  const setTypeface = useCallback((id: TypefaceId) => {
    setSetting('typeface', id);
    setTypefaceState(findTypeface(id));
  }, []);
  const value = useMemo(() => ({ mode, isDark, setMode, typeface, setTypeface }), [mode, isDark, setMode, typeface, setTypeface]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const ctx = useContext(Ctx);
  const system = useColorScheme();
  const isDark = ctx ? ctx.isDark : system === 'dark';
  const c = isDark ? dark : light;
  const shadow = {
    shadowColor: c.shadow,
    shadowOpacity: isDark ? 0.35 : 0.07,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  };
  return {
    c,
    isDark,
    shadow,
    mode: ctx?.mode ?? 'system',
    setMode: ctx?.setMode ?? (() => {}),
    type: ctx?.typeface ?? findTypeface(null),
    setTypeface: ctx?.setTypeface ?? (() => {}),
  };
}

// Kept for the model catalog; families are now drawn as geometric shapes.
export const familyColors: Record<string, string> = {
  Qwen: '#E4572E',
  Llama: '#151412',
  Gemma: '#C7821B',
  Phi: '#6E695F',
};

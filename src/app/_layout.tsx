import { InstrumentSerif_400Regular, InstrumentSerif_400Regular_Italic } from '@expo-google-fonts/instrument-serif';
import { BricolageGrotesque_600SemiBold, BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque';
import { Fraunces_400Regular_Italic, Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono';
import { Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { SpaceGrotesk_500Medium, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { syncSampleNotes } from '@/rag/sampleNotes';
import { I18nProvider, useI18n } from '@/i18n';
import { LlamaProvider } from '@/llm/LlamaProvider';
import { InkTransitionProvider } from '@/ui/InkTransition';
import { AppThemeProvider, fonts, useTheme } from '@/ui/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [loaded] = useFonts({
    InstrumentSerif_400Regular,
    InstrumentSerif_400Regular_Italic,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Fraunces_600SemiBold,
    Fraunces_400Regular_Italic,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_700Bold,
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_800ExtraBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
    JetBrainsMono_700Bold,
  });
  useEffect(() => {
    if (loaded) SplashScreen.hideAsync().catch(() => {});
  }, [loaded]);
  if (!loaded) return null;

  return (
    <AppThemeProvider>
      <InkTransitionProvider>
        <I18nProvider>
          <LlamaProvider>
            <SampleNotesSync />
            <Navigation />
          </LlamaProvider>
        </I18nProvider>
      </InkTransitionProvider>
    </AppThemeProvider>
  );
}

/** Keeps the demo notes in the current app language. */
function SampleNotesSync() {
  const { lang } = useI18n();
  useEffect(() => {
    syncSampleNotes(lang).catch(() => {});
  }, [lang]);
  return null;
}

function Navigation() {
  const { c, isDark } = useTheme();
  const { t } = useI18n();
  const base = isDark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: { ...base.colors, primary: c.accent, background: c.bg, card: c.bg, text: c.text, border: c.border },
  };
  const sheet = { presentation: 'formSheet', headerShown: false, sheetGrabberVisible: true, contentStyle: { backgroundColor: c.bg } } as const;
  return (
    <ThemeProvider value={navTheme}>
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerStyle: { backgroundColor: c.bg },
          headerTitleStyle: { fontFamily: fonts.semibold, color: c.text },
          headerBackButtonDisplayMode: 'minimal',
          headerTintColor: c.text,
          contentStyle: { backgroundColor: c.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="note/[id]" options={{ title: '', headerBackTitle: t('tabs.notes') }} />
        <Stack.Screen name="model-picker" options={{ ...sheet, sheetAllowedDetents: [0.6, 1] }} />
        <Stack.Screen name="settings" options={{ ...sheet, sheetAllowedDetents: [0.85, 1] }} />
      </Stack>
      <StatusBar style={isDark ? 'light' : 'dark'} />
    </ThemeProvider>
  );
}

import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { StyleSheet, type ColorValue } from 'react-native';
import { useI18n } from '@/i18n';
import { fonts, useTheme } from '@/ui/theme';

type IconName = keyof typeof Ionicons.glyphMap;

function icon(active: IconName, inactive: IconName) {
  return function TabIcon({ color, focused }: { color: ColorValue; size: number; focused: boolean }) {
    return <Ionicons name={focused ? active : inactive} color={color as string} size={22} />;
  };
}

export default function TabLayout() {
  const { c } = useTheme();
  const { t } = useI18n();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.textFaint,
        tabBarStyle: { backgroundColor: c.bg, borderTopColor: c.border, borderTopWidth: StyleSheet.hairlineWidth },
        tabBarLabelStyle: { fontSize: 10.5, fontFamily: fonts.medium, letterSpacing: 0.4 },
        sceneStyle: { backgroundColor: c.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.assistant'), tabBarIcon: icon('sparkles', 'sparkles-outline') }} />
      <Tabs.Screen name="notes" options={{ title: t('tabs.notes'), tabBarIcon: icon('reader', 'reader-outline') }} />
      <Tabs.Screen name="models" options={{ title: t('tabs.models'), tabBarIcon: icon('shapes', 'shapes-outline') }} />
      <Tabs.Screen name="benchmark" options={{ title: t('tabs.benchmark'), tabBarIcon: icon('pulse', 'pulse-outline') }} />
    </Tabs>
  );
}

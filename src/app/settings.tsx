import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { LANGUAGES, useI18n, type LangSetting } from '@/i18n';
import { Divider, Eyebrow, Headline, T, tap } from '@/ui/components';
import { TYPEFACES, useTheme, type ThemeMode } from '@/ui/theme';

export default function SettingsScreen() {
  const { c, mode, setMode, type, setTypeface } = useTheme();
  const { t, setting, setLanguage } = useI18n();

  const languages: { code: LangSetting; label: string; flag: string }[] = [
    ...LANGUAGES.map((l) => ({ code: l.code, label: l.name, flag: l.flag })),
    { code: 'system', label: t('settings.system'), flag: '📱' },
  ];
  const themes: { code: ThemeMode; label: string; icon: 'sunny-outline' | 'moon-outline' | 'phone-portrait-outline' }[] = [
    { code: 'light', label: t('settings.theme.light'), icon: 'sunny-outline' },
    { code: 'dark', label: t('settings.theme.dark'), icon: 'moon-outline' },
    { code: 'system', label: t('settings.theme.system'), icon: 'phone-portrait-outline' },
  ];

  const Row = ({ selected, onPress, left, label }: { selected: boolean; onPress: () => void; left: React.ReactNode; label: string }) => (
    <>
      <Pressable
        onPress={() => (tap(), onPress())}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, opacity: pressed ? 0.55 : 1 })}
      >
        {left}
        <T size={16} weight={selected ? 'semibold' : 'regular'} style={{ flex: 1 }}>
          {label}
        </T>
        <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={selected ? c.accent : c.textFaint} />
      </Pressable>
      <Divider />
    </>
  );

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 30, paddingBottom: 40, gap: 6 }}>
      <Headline text={t('title.settings')} size={44} style={{ marginBottom: 18 }} />

      <Eyebrow>{t('settings.theme')}</Eyebrow>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 8, marginBottom: 24 }}>
        {themes.map((th) => {
          const selected = mode === th.code;
          return (
            <Pressable
              key={th.code}
              onPress={() => (tap(), setMode(th.code))}
              style={{
                flex: 1,
                alignItems: 'center',
                gap: 8,
                paddingVertical: 16,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: selected ? c.primary : c.border,
                backgroundColor: selected ? c.primary : 'transparent',
              }}
            >
              <Ionicons name={th.icon} size={22} color={selected ? c.onPrimary : c.text} />
              <T size={13} weight="medium" color={selected ? c.onPrimary : c.text}>
                {th.label}
              </T>
            </Pressable>
          );
        })}
      </View>

      <Eyebrow>{t('settings.typography')}</Eyebrow>
      <Divider style={{ marginTop: 8 }} />
      {TYPEFACES.map((tf) => {
        const selected = tf.id === type.id;
        return (
          <View key={tf.id}>
            <Pressable
              onPress={() => (tap(), setTypeface(tf.id))}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, opacity: pressed ? 0.55 : 1 })}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontFamily: tf.display, fontSize: Math.round(30 * tf.scale), color: c.text, letterSpacing: tf.tracking * 0.6 }}>
                  {t('title.notes')
                    .split(/(\*[^*]+\*)/g)
                    .filter(Boolean)
                    .map((part, i) =>
                      part.startsWith('*') ? (
                        <Text key={i} style={{ fontFamily: tf.accent, color: c.accent }}>
                          {part.slice(1, -1)}
                        </Text>
                      ) : (
                        part
                      ),
                    )}
                  {'  '}
                  <Text style={{ fontFamily: tf.number, fontSize: Math.round(30 * tf.numberScale), letterSpacing: tf.numberTracking * (30 * tf.numberScale) / 40 }}>34.8</Text>
                </Text>
                <T size={12} muted>
                  {tf.label}
                </T>
              </View>
              <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={selected ? c.accent : c.textFaint} />
            </Pressable>
            <Divider />
          </View>
        );
      })}
      <T size={12} muted style={{ marginTop: 8, marginBottom: 24 }}>
        {t('settings.typographyHint')}
      </T>

      <Eyebrow>{t('settings.language')}</Eyebrow>
      <Divider style={{ marginTop: 8 }} />
      {languages.map((o) => (
        <Row
          key={o.code}
          selected={o.code === setting}
          onPress={() => setLanguage(o.code)}
          label={o.label}
          left={<T size={22}>{o.flag}</T>}
        />
      ))}
      <T size={12} muted style={{ marginTop: 8, marginBottom: 24 }}>
        {t('settings.languageHint')}
      </T>

      <Eyebrow>{t('settings.about')}</Eyebrow>
      <T serif size={24} style={{ marginTop: 8, lineHeight: 28 }}>
        {t('settings.aboutBody')}
      </T>
    </ScrollView>
  );
}

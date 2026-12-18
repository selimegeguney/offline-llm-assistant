import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { useI18n } from '@/i18n';
import { isDownloaded } from '@/llm/engine';
import { useLlama } from '@/llm/LlamaProvider';
import { CHAT_MODELS, formatSize } from '@/llm/models';
import { Badge, Button, Divider, Eyebrow, FamilyMark, Headline, T, tap } from '@/ui/components';
import { useTheme } from '@/ui/theme';

// Bottom sheet for switching the active chat model from the chat screen.
export default function ModelPicker() {
  const { c } = useTheme();
  const { t } = useI18n();
  const { chatModelId, selectChatModel, loading, exclusive } = useLlama();
  const downloaded = CHAT_MODELS.filter(isDownloaded);

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ paddingHorizontal: 22, paddingTop: 30, paddingBottom: 30, gap: 6 }}>
      <Eyebrow>{t('picker.subtitle')}</Eyebrow>
      <Headline text={`*${t('picker.title')}*`} size={38} style={{ marginBottom: 10 }} />
      <Divider />
      {downloaded.length === 0 && (
        <T muted style={{ paddingVertical: 14 }}>
          {t('picker.none')}
        </T>
      )}
      {downloaded.map((m) => {
        const active = m.id === chatModelId;
        return (
          <View key={m.id}>
            <Pressable
              disabled={loading || !!exclusive}
              onPress={async () => {
                tap();
                router.back();
                if (!active) await selectChatModel(m.id);
              }}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, opacity: pressed ? 0.55 : 1 })}
            >
              <FamilyMark family={m.family} size={44} />
              <View style={{ flex: 1, gap: 4 }}>
                <T serif size={24}>
                  {m.name}
                </T>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <Badge label={m.quant} />
                  <T size={12} muted>
                    {formatSize(m.sizeBytes)}
                  </T>
                </View>
              </View>
              <Ionicons name={active ? 'radio-button-on' : 'radio-button-off'} size={22} color={active ? c.accent : c.textFaint} />
            </Pressable>
            <Divider />
          </View>
        );
      })}
      <Button
        title={t('picker.more')}
        iconRight="arrow-forward"
        variant="outline"
        style={{ marginTop: 16 }}
        onPress={() => {
          router.back();
          router.push('/models');
        }}
      />
    </ScrollView>
  );
}

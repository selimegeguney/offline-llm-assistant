import Ionicons from '@expo/vector-icons/Ionicons';
import { Paths } from 'expo-file-system';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, SectionList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '@/i18n';
import { deleteModel, downloadModel, isDownloaded, unloadChatModel } from '@/llm/engine';
import { useLlama } from '@/llm/LlamaProvider';
import { ALL_MODELS, CHAT_MODELS, EMBEDDING_MODELS, formatSize, type ModelSpec } from '@/llm/models';
import { Badge, Button, Divider, Eyebrow, FamilyMark, PageHeader, ProgressLine, SectionTitle, StatusDot, T, tap } from '@/ui/components';
import { useTheme } from '@/ui/theme';

// Group chat models by base model so quantization variants sit together.
function groupByModel(models: ModelSpec[]) {
  const map = new Map<string, ModelSpec[]>();
  models.forEach((m) => map.set(m.name, [...(map.get(m.name) ?? []), m]));
  return [...map.values()];
}

export default function ModelsScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const { chatModelId, chat, loading, exclusive, selectChatModel, embeddingModelId, enableEmbedding } = useLlama();
  const locked = loading || !!exclusive;
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [, force] = useState(0);
  const rerender = () => force((x) => x + 1);
  useFocusEffect(useCallback(() => rerender(), []));

  const free = Paths.availableDiskSpace;
  const total = Paths.totalDiskSpace;
  const usedByModels = ALL_MODELS.filter(isDownloaded).reduce((s, m) => s + m.sizeBytes, 0);
  const [freeNum, freeUnit] = formatSize(free).split(' ');

  const download = async (spec: ModelSpec) => {
    if (spec.sizeBytes > free - 500e6) {
      Alert.alert(t('models.noSpaceTitle'), t('models.noSpaceBody', { need: formatSize(spec.sizeBytes), free: formatSize(free) }));
      return;
    }
    tap();
    setProgress((p) => ({ ...p, [spec.id]: 0 }));
    try {
      await downloadModel(spec, (f) => setProgress((p) => ({ ...p, [spec.id]: f })));
      if (spec.kind === 'embedding') await enableEmbedding();
    } catch (e) {
      Alert.alert(t('models.downloadFailed'), String(e));
    } finally {
      setProgress(({ [spec.id]: _, ...rest }) => rest);
      rerender();
    }
  };

  const remove = (spec: ModelSpec) =>
    Alert.alert(t('models.deleteTitle', { name: `${spec.name} ${spec.quant}` }), t('models.deleteBody', { size: formatSize(spec.sizeBytes) }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          if (spec.id === chatModelId) await unloadChatModel();
          deleteModel(spec);
          if (spec.id === chatModelId) await selectChatModel(spec.id);
          rerender();
        },
      },
    ]);

  const variantRow = (spec: ModelSpec) => {
    const downloaded = isDownloaded(spec);
    const p = progress[spec.id];
    const active = spec.kind === 'chat' ? spec.id === chatModelId && !!chat : spec.id === embeddingModelId;
    return (
      <View key={spec.id} style={styles.variant}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Badge label={spec.quant} color={active ? c.accent : c.text} solid={active} />
          <T size={13} muted style={{ flex: 1 }}>
            {formatSize(spec.sizeBytes)}
          </T>
          {p !== undefined ? (
            <T size={13} weight="semibold" color={c.accent}>
              {Math.round(p * 100)}%
            </T>
          ) : downloaded ? (
            <>
              {active ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <StatusDot color={c.accent} />
                  <Eyebrow color={c.accent}>{t('models.active')}</Eyebrow>
                </View>
              ) : (
                spec.kind === 'chat' && <Button title={t('models.use')} small onPress={() => selectChatModel(spec.id)} disabled={locked} />
              )}
              <Pressable onPress={() => remove(spec)} hitSlop={10} disabled={locked}>
                <Ionicons name="close" size={18} color={c.textFaint} />
              </Pressable>
            </>
          ) : (
            <Button title={t('models.download')} iconRight="arrow-down" small variant="outline" onPress={() => download(spec)} />
          )}
        </View>
        {p !== undefined && (
          <View style={{ marginTop: 10 }}>
            <ProgressLine value={p} />
          </View>
        )}
      </View>
    );
  };

  const modelBlock = (variants: ModelSpec[]) => {
    const m = variants[0];
    return (
      <View style={styles.block}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 4 }}>
          <FamilyMark family={m.family} size={48} />
          <View style={{ flex: 1 }}>
            <T serif size={28}>
              {m.name}
            </T>
            <T size={12} muted>
              {t('models.params', { p: m.params, kind: t(m.kind === 'embedding' ? 'models.kind.embedding' : 'models.kind.chat') })}
            </T>
          </View>
        </View>
        {variants.map(variantRow)}
      </View>
    );
  };

  return (
    <SectionList
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: insets.top + 6, paddingBottom: 30 }}
      stickySectionHeadersEnabled={false}
      sections={[
        { title: t('models.chatSection'), data: groupByModel(CHAT_MODELS) },
        { title: t('models.embedSection'), data: groupByModel(EMBEDDING_MODELS) },
      ]}
      keyExtractor={(v) => v[0].name}
      renderSectionHeader={({ section }) => <SectionTitle>{section.title}</SectionTitle>}
      renderItem={({ item }) => modelBlock(item)}
      ItemSeparatorComponent={Divider}
      ListHeaderComponent={
        <View style={{ gap: 14, marginBottom: 14 }}>
          <PageHeader eyebrow={`03 — ${t('tabs.models')}`} title={t('title.models')} />
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <T number size={64}>
              {freeNum}
            </T>
            <T serif italic size={28} color={c.accent}>
              {freeUnit}
            </T>
            <T size={13} muted style={{ flex: 1 }}>
              {t('models.freeCaption')}
            </T>
          </View>
          <ProgressLine value={(total - free) / total} height={4} color={c.text} />
          <T size={12} muted>
            {t('models.usage', { size: formatSize(usedByModels) })}
          </T>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  block: { paddingVertical: 18 },
  variant: { paddingVertical: 10 },
});

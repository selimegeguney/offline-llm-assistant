import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { db, listNotes, type Note } from '@/db/database';
import { useI18n } from '@/i18n';
import { useLlama } from '@/llm/LlamaProvider';
import { embedTag, reindexAll } from '@/rag/rag';
import { addSampleNotes, onSampleNotesChanged } from '@/rag/sampleNotes';
import { Button, Divider, EmptyState, Eyebrow, PageHeader, StatusDot, T, tap } from '@/ui/components';
import { fonts, useTheme } from '@/ui/theme';

function useRelativeDate() {
  const { t, locale } = useI18n();
  return (ms: number) => {
    const days = Math.floor((Date.now() - ms) / 86_400_000);
    if (days <= 0) return t('date.today');
    if (days === 1) return t('date.yesterday');
    if (days < 7) return t('date.daysAgo', { n: days });
    return new Date(ms).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
  };
}

export default function NotesScreen() {
  const { c, shadow } = useTheme();
  const insets = useSafeAreaInsets();
  const { embeddingModelId } = useLlama();
  const { t, lang, locale } = useI18n();
  const relativeDate = useRelativeDate();
  const [notes, setNotes] = useState<Note[]>([]);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(() => setNotes(listNotes()), []);
  useFocusEffect(refresh);
  // Demo notes are re-translated when the app language changes.
  useEffect(() => onSampleNotesChanged(refresh), [refresh]);

  const embedded =
    db.getFirstSync<{ n: number }>('SELECT COUNT(DISTINCT note_id) AS n FROM note_chunks WHERE embed_model = ?', embedTag() ?? '')?.n ?? 0;

  const q = query.trim().toLocaleLowerCase(locale);
  const visible = q ? notes.filter((n) => `${n.title} ${n.body}`.toLocaleLowerCase(locale).includes(q)) : notes;

  const addSamples = async () => {
    setBusy(t('notes.addingSamples'));
    await addSampleNotes(lang);
    setBusy(null);
    refresh();
  };

  const reindex = async () => {
    try {
      await reindexAll((d, n) => setBusy(t('notes.indexing', { done: d, total: n })));
    } catch (e) {
      Alert.alert(t('common.error'), String(e));
    }
    setBusy(null);
    refresh();
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <FlatList
        data={visible}
        keyExtractor={(n) => String(n.id)}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: insets.top + 6, paddingBottom: 110 }}
        keyboardDismissMode="on-drag"
        ListHeaderComponent={
          <View style={{ gap: 16, marginBottom: 6 }}>
            <PageHeader eyebrow={`02 — ${t('tabs.notes')}`} title={t('title.notes')} />
            <View style={[styles.search, { borderColor: c.border }]}>
              <Ionicons name="search" size={16} color={c.textMuted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={t('notes.search')}
                placeholderTextColor={c.textFaint}
                style={{ flex: 1, color: c.text, fontSize: 15, fontFamily: fonts.regular }}
                clearButtonMode="while-editing"
              />
            </View>
            {notes.length > 0 && (
              <View style={styles.ragRow}>
                <StatusDot color={embeddingModelId ? c.success : c.accent} />
                <View style={{ flex: 1 }}>
                  <T size={13} weight="semibold">
                    {embeddingModelId ? t('notes.rag.semantic') : t('notes.rag.keyword')}
                  </T>
                  <T size={12} muted>
                    {busy ?? (embeddingModelId ? t('notes.rag.indexed', { done: embedded, total: notes.length }) : t('notes.rag.hint'))}
                  </T>
                </View>
                {embeddingModelId && <Button title={t('notes.reindex')} small variant="outline" onPress={reindex} disabled={!!busy} />}
              </View>
            )}
            {visible.length > 0 && <Divider />}
          </View>
        }
        ListEmptyComponent={
          q ? (
            <T muted style={{ textAlign: 'center', marginTop: 30 }}>
              {t('notes.noResults', { q: query })}
            </T>
          ) : (
            <EmptyState title={t('notes.emptyTitle')} subtitle={t('notes.emptySubtitle')}>
              <Button title={t('notes.addSamples')} icon="sparkles-outline" variant="outline" onPress={addSamples} loading={!!busy} />
            </EmptyState>
          )
        }
        ItemSeparatorComponent={Divider}
        renderItem={({ item, index }) => (
          <Pressable onPress={() => router.push(`/note/${item.id}`)} style={({ pressed }) => [styles.note, { opacity: pressed ? 0.55 : 1 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Eyebrow>{`N° ${String(visible.length - index).padStart(2, '0')}`}</Eyebrow>
              <Eyebrow>{relativeDate(item.updated_at)}</Eyebrow>
            </View>
            <T serif size={26} numberOfLines={2} style={{ marginTop: 6 }}>
              {item.title}
            </T>
            <T size={14} muted numberOfLines={2} style={{ marginTop: 4 }}>
              {item.body}
            </T>
          </Pressable>
        )}
      />
      <Pressable
        onPress={() => (tap(), router.push('/note/new'))}
        style={({ pressed }) => [styles.fab, shadow, { backgroundColor: c.primary, transform: [{ scale: pressed ? 0.94 : 1 }] }]}
      >
        <Ionicons name="add" size={28} color={c.onPrimary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 11 },
  ragRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  note: { paddingVertical: 18 },
  fab: { position: 'absolute', right: 20, bottom: 20, width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { deleteNote, getNote, saveNote } from '@/db/database';
import { useI18n } from '@/i18n';
import { indexNote } from '@/rag/rag';
import { Divider, Eyebrow, tap } from '@/ui/components';
import { fonts, useTheme } from '@/ui/theme';

export default function NoteEditor() {
  const { c, type } = useTheme();
  const { t, locale } = useI18n();
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const existing = isNew ? null : getNote(Number(id));
  const [title, setTitle] = useState(existing?.title ?? '');
  const [body, setBody] = useState(existing?.body ?? '');
  const [saving, setSaving] = useState(false);
  const [openedAt] = useState(() => Date.now());

  const save = async () => {
    if (!title.trim() && !body.trim()) return router.back();
    tap();
    setSaving(true);
    const noteId = saveNote({ id: existing?.id, title: title.trim() || t('editor.untitled'), body: body.trim() });
    await indexNote(noteId); // chunk + embed so the assistant can find it
    router.back();
  };

  const remove = () =>
    Alert.alert(t('editor.deleteTitle'), t('editor.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          deleteNote(existing!.id);
          router.back();
        },
      },
    ]);

  const words = body.trim() ? body.trim().split(/\s+/).length : 0;
  const date = new Date(existing?.updated_at ?? openedAt).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={100}>
      <Stack.Screen
        options={{
          title: '',
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 18, alignItems: 'center' }}>
              {!isNew && (
                <Pressable onPress={remove} hitSlop={8}>
                  <Ionicons name="trash-outline" size={20} color={c.textMuted} />
                </Pressable>
              )}
              <Pressable onPress={save} disabled={saving} hitSlop={8} style={{ backgroundColor: c.primary, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 }}>
                <Text style={{ color: c.onPrimary, fontFamily: fonts.semibold, fontSize: 14 }}>{saving ? t('editor.saving') : t('editor.done')}</Text>
              </Pressable>
            </View>
          ),
        }}
      />
      <View style={{ flex: 1, paddingHorizontal: 22, paddingTop: 4, gap: 10 }}>
        <Eyebrow>{isNew ? t('editor.new') : date}</Eyebrow>
        <TextInput
          style={[styles.title, { color: c.text, fontFamily: type.display, fontSize: Math.round(38 * type.scale), lineHeight: Math.round(38 * type.scale * 1.15) }]}
          value={title}
          onChangeText={setTitle}
          placeholder={t('editor.titlePh')}
          placeholderTextColor={c.textFaint}
          autoFocus={isNew}
          multiline
        />
        <Divider />
        <TextInput
          style={[styles.body, { color: c.text }]}
          value={body}
          onChangeText={setBody}
          placeholder={t('editor.bodyPh')}
          placeholderTextColor={c.textFaint}
          multiline
          textAlignVertical="top"
        />
        <Eyebrow style={{ textAlign: 'right', paddingVertical: 8 }}>{t('editor.words', { n: words })}</Eyebrow>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 38, fontFamily: fonts.display, lineHeight: 42, paddingVertical: 4 },
  body: { flex: 1, fontSize: 17, lineHeight: 26, fontFamily: fonts.regular, paddingTop: 8 },
});

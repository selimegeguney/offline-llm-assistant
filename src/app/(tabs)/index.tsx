import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { runAgentTurn, type AgentTurn, type ConfirmTool } from '@/assistant/agent';
import { APP_NAME } from '@/config';
import { useI18n } from '@/i18n';
import type { TranslationKey } from '@/i18n/en';
import { stopGeneration } from '@/llm/engine';
import { useLlama } from '@/llm/LlamaProvider';
import { getModel } from '@/llm/models';
import {
  Button,
  Chip,
  Divider,
  Eyebrow,
  Headline,
  HeroArt,
  IconButton,
  StatusDot,
  T,
  ThemeToggle,
  TypingDots,
  tap,
  type IconName,
} from '@/ui/components';
import { fonts, radius, useTheme } from '@/ui/theme';

const SUGGESTIONS: { icon: IconName; title: TranslationKey; text: TranslationKey }[] = [
  { icon: 'people-outline', title: 'chat.sugg.notes', text: 'chat.sugg.1' },
  { icon: 'medkit-outline', title: 'chat.sugg.notes', text: 'chat.sugg.2' },
  { icon: 'calendar-outline', title: 'chat.sugg.calendar', text: 'chat.sugg.3' },
  { icon: 'add-circle-outline', title: 'chat.sugg.add', text: 'chat.sugg.4' },
];

type UiMessage = { id: string; role: 'user' | 'assistant'; content: string; turn?: AgentTurn };

export default function ChatScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { t, lang } = useI18n();
  const { chat, chatModelId, loading, exclusive, error } = useLlama();
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [useNotes, setUseNotes] = useState(true);
  const [useCalendar, setUseCalendar] = useState(true);
  const listRef = useRef<FlatList<UiMessage>>(null);
  const spec = getModel(chatModelId);
  const ready = !!chat && !loading && !exclusive;

  const send = async (override?: string) => {
    const text = (override ?? input).trim();
    if (!text || busy || !ready) return;
    tap();
    setInput('');
    setBusy(true);
    const history = messages.map(({ role, content }) => ({ role, content }));
    const botId = `a${Date.now()}`;
    setMessages((m) => [...m, { id: `u${Date.now()}`, role: 'user', content: text }, { id: botId, role: 'assistant', content: '' }]);
    const patch = (fn: (m: UiMessage) => UiMessage) => setMessages((prev) => prev.map((m) => (m.id === botId ? fn(m) : m)));
    try {
      const turn = await runAgentTurn(history, text, { useNotes, useCalendar, lang }, (s) => patch((m) => ({ ...m, content: s })), confirmTool);
      patch((m) => ({ ...m, content: turn.text, turn }));
    } catch (e) {
      patch((m) => ({ ...m, content: `⚠️ ${String(e)}` }));
    } finally {
      setBusy(false);
    }
  };

  const confirmTool: ConfirmTool = (call) =>
    new Promise((resolve) => {
      let a: { title?: string; start?: string; duration_minutes?: number } = {};
      try {
        a = JSON.parse(call.arguments || '{}');
      } catch {}
      Alert.alert(
        t('chat.confirmEventTitle'),
        t('chat.confirmEventBody', { title: a.title ?? '?', when: (a.start ?? '?').replace('T', ' '), min: a.duration_minutes ?? 60 }),
        [
          { text: t('common.cancel'), style: 'cancel', onPress: () => resolve(false) },
          { text: t('chat.confirmAdd'), onPress: () => resolve(true) },
        ],
        { cancelable: true, onDismiss: () => resolve(false) },
      );
    });

  const statusColor = loading || exclusive ? c.warning : chat ? c.success : c.danger;
  const statusText = exclusive
    ? t('chat.status.benchmark')
    : loading
    ? t('chat.status.loading')
    : chat
      ? t('chat.status.ready', { device: chat.gpu ? 'GPU' : 'CPU' })
      : t('chat.status.none');

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Top bar */}
      <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
        <View style={styles.row}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <HeroArt size={30} />
            <T size={20} weight="bold" style={{ letterSpacing: -0.4 }}>
              {APP_NAME}
            </T>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {messages.length > 0 && <IconButton icon="add" onPress={() => !busy && setMessages([])} />}
            <ThemeToggle />
            <IconButton icon="options-outline" onPress={() => router.push('/settings')} />
          </View>
        </View>

        <Pressable onPress={() => (tap(), router.push('/model-picker'))} style={({ pressed }) => [styles.modelRow, { opacity: pressed ? 0.6 : 1 }]}>
          <View style={{ flex: 1 }}>
            <T size={15} weight="semibold" numberOfLines={1}>
              {spec ? `${spec.name}` : t('chat.selectModel')}
              {spec && <T size={15} muted>{`  ${spec.quant}`}</T>}
            </T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <StatusDot color={statusColor} />
              <T size={12} muted>
                {statusText}
              </T>
            </View>
          </View>
          <Ionicons name="chevron-down" size={18} color={c.textMuted} />
        </Pressable>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip icon="reader-outline" label={t('tabs.notes')} selected={useNotes} onPress={() => setUseNotes((v) => !v)} />
          <Chip icon="calendar-outline" label={t('chat.toggle.calendar')} selected={useCalendar} onPress={() => setUseCalendar((v) => !v)} />
        </View>
      </View>
      <Divider />

      {/* Body */}
      {!ready ? (
        <View style={styles.center}>
          {loading ? (
            <>
              <ActivityIndicator size="large" color={c.accent} />
              <T muted>{t('chat.loadingModel')}</T>
            </>
          ) : (
            <>
              <HeroArt size={110} />
              <T muted style={{ textAlign: 'center' }}>
                {error ?? t('chat.modelMissing')}
              </T>
              <Button title={t('chat.downloadModel')} iconRight="arrow-forward" onPress={() => router.push('/models')} />
            </>
          )}
        </View>
      ) : (
        <FlatList
          ref={listRef}
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 20, gap: 22, flexGrow: 1 }}
          data={messages}
          keyExtractor={(m) => m.id}
          keyboardDismissMode="interactive"
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          ListEmptyComponent={
            <View style={{ flex: 1, justifyContent: 'center', gap: 26 }}>
              <View style={{ gap: 14 }}>
                <HeroArt size={96} />
                <Headline text={t('chat.hero')} size={46} />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="lock-closed" size={12} color={c.accent} />
                  <T size={13} muted style={{ flexShrink: 1 }}>
                    {t('chat.heroPrivacy')}
                  </T>
                </View>
              </View>
              <View>
                <Divider />
                {SUGGESTIONS.map((s, i) => (
                  <View key={s.text}>
                    <Pressable onPress={() => send(t(s.text))} style={({ pressed }) => [styles.suggestion, { opacity: pressed ? 0.55 : 1 }]}>
                      <T number size={22} color={c.accent} style={{ width: 34 }}>
                        {`0${i + 1}`}
                      </T>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Eyebrow>{t(s.title)}</Eyebrow>
                        <T size={15} weight="medium">
                          {t(s.text)}
                        </T>
                      </View>
                      <Ionicons name="arrow-up-outline" size={18} color={c.textMuted} style={{ transform: [{ rotate: '45deg' }] }} />
                    </Pressable>
                    <Divider />
                  </View>
                ))}
              </View>
            </View>
          }
          renderItem={({ item }) => <Message msg={item} />}
        />
      )}

      {/* Composer */}
      <View style={styles.composerWrap}>
        <View style={[styles.composer, { backgroundColor: c.surface, borderColor: c.border }]}>
          <TextInput
            style={[styles.input, { color: c.text }]}
            value={input}
            onChangeText={setInput}
            placeholder={ready ? t('chat.placeholder') : t('chat.placeholderDisabled')}
            placeholderTextColor={c.textFaint}
            editable={ready}
            onSubmitEditing={() => send()}
            returnKeyType="send"
            multiline
            submitBehavior="submit"
          />
          <Pressable
            onPress={busy ? () => (tap(), stopGeneration()) : () => send()}
            disabled={!ready || (!busy && !input.trim())}
            style={[styles.sendBtn, { backgroundColor: busy ? c.accent : c.primary, opacity: !ready || (!busy && !input.trim()) ? 0.25 : 1 }]}
          >
            <Ionicons name={busy ? 'stop' : 'arrow-up'} size={18} color={busy ? '#fff' : c.onPrimary} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function Message({ msg }: { msg: UiMessage }) {
  const { c } = useTheme();
  const { t } = useI18n();

  if (msg.role === 'user') {
    return (
      <View style={[styles.userBubble, { backgroundColor: c.userBubble }]}>
        <T size={15} color={c.onUserBubble}>
          {msg.content}
        </T>
      </View>
    );
  }

  const turn = msg.turn;
  const final = turn?.stats[turn.stats.length - 1];
  const sources = turn ? [...new Set(turn.sources.map((s) => s.title))] : [];
  return (
    <View style={{ gap: 10, paddingRight: 24 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <StatusDot color={c.accent} size={8} />
        <Eyebrow>{APP_NAME}</Eyebrow>
      </View>
      {msg.content ? (
        <T size={16} selectable style={{ lineHeight: 24 }}>
          {msg.content}
        </T>
      ) : (
        <TypingDots />
      )}
      {turn && (sources.length > 0 || turn.tools.length > 0) && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {sources.map((s) => (
            <MetaPill key={s} icon="reader-outline" text={s} />
          ))}
          {turn.tools.map((tool, i) => (
            <MetaPill
              key={i}
              icon={tool.error ? 'alert-circle-outline' : 'calendar-outline'}
              text={tool.name !== 'create_event' ? t('chat.calendarRead') : tool.error ? t('chat.eventDeclined') : t('chat.eventAdded')}
              color={tool.error ? c.danger : c.accent}
            />
          ))}
        </View>
      )}
      {final && (
        <T size={11} faint>
          {t('chat.stats', { ttft: (turn!.stats[0].ttftMs / 1000).toFixed(1), tps: final.genTps.toFixed(1) })}
          {turn!.retrievalMode ? ` · ${t(turn!.retrievalMode === 'embedding' ? 'chat.search.semantic' : 'chat.search.keyword')}` : ''}
        </T>
      )}
    </View>
  );
}

function MetaPill({ icon, text, color }: { icon: IconName; text: string; color?: string }) {
  const { c } = useTheme();
  const col = color ?? c.text;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: c.border, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
      <Ionicons name={icon} size={12} color={col} />
      <T size={12} weight="medium" color={col} numberOfLines={1}>
        {text}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 14, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modelRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32 },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  userBubble: { alignSelf: 'flex-end', maxWidth: '82%', borderRadius: 22, borderBottomRightRadius: 6, paddingHorizontal: 16, paddingVertical: 11 },
  composerWrap: { paddingHorizontal: 14, paddingTop: 8, paddingBottom: 10 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, paddingLeft: 18, paddingRight: 6, paddingVertical: 6, gap: 8 },
  input: { flex: 1, fontSize: 16, fontFamily: fonts.regular, maxHeight: 120, paddingTop: 9, paddingBottom: 9 },
  sendBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});

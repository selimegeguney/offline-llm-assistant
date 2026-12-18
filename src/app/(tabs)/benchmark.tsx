import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BENCH_LANGS, BENCH_PROMPTS, type BenchLang } from '@/bench/prompts';
import { deleteRun, deviceLabel, exportCsv, listRuns, runBenchmark, type BenchProgress, type RunSummary } from '@/bench/runner';
import { useI18n } from '@/i18n';
import { isDownloaded, setExclusive } from '@/llm/engine';
import { useLlama } from '@/llm/LlamaProvider';
import { CHAT_MODELS, getModel } from '@/llm/models';
import { Badge, Button, Card, Chip, Divider, Eyebrow, FamilyMark, PageHeader, ProgressLine, SectionTitle, T } from '@/ui/components';
import { useTheme } from '@/ui/theme';

export default function BenchmarkScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { t, locale } = useI18n();
  const { chatModelId, selectChatModel } = useLlama();
  const [modelId, setModelId] = useState(chatModelId);
  const [reps, setReps] = useState(3);
  const [maxTokens, setMaxTokens] = useState(128);
  const [langs, setLangs] = useState<Record<BenchLang, boolean>>({ en: true, pl: true, tr: true });
  const [progress, setProgress] = useState<BenchProgress | null>(null);
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const stopRef = useRef(false);

  const downloaded = CHAT_MODELS.filter(isDownloaded);
  useFocusEffect(useCallback(() => setRuns(listRuns()), []));

  const selectedLangs = (Object.keys(langs) as BenchLang[]).filter((l) => langs[l]);
  const promptCount = BENCH_PROMPTS.filter((p) => selectedLangs.includes(p.lang)).length;
  const fastest = Math.max(1, ...runs.map((r) => r.avg_gen_tps));

  const start = async () => {
    const model = getModel(modelId);
    if (!model || !isDownloaded(model)) return Alert.alert(t('bench.selectModelTitle'), t('bench.selectModelBody'));
    if (!selectedLangs.length) return Alert.alert(t('bench.selectLangTitle'), t('bench.selectLangBody'));
    stopRef.current = false;
    setProgress({ done: 0, total: promptCount * reps });
    // Chat and model switching are blocked while the benchmark owns the model.
    setExclusive('benchmark');
    try {
      await runBenchmark({ model, repetitions: reps, maxTokens, langs: selectedLangs, coldLoad: true }, setProgress, () => stopRef.current);
      await selectChatModel(model.id); // keep the provider in sync with the loaded model
    } catch (e) {
      Alert.alert(t('bench.errorTitle'), String(e));
    } finally {
      setExclusive(null);
      setProgress(null);
      setRuns(listRuns());
    }
  };

  const running = progress !== null;

  return (
    <FlatList
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: insets.top + 6, paddingBottom: 30 }}
      data={runs}
      keyExtractor={(r) => r.run_id}
      ItemSeparatorComponent={Divider}
      ListHeaderComponent={
        <View style={{ gap: 14 }}>
          <PageHeader eyebrow={`04 — ${t('tabs.benchmark')}`} title={t('title.benchmark')} />
          <Card style={{ gap: 16 }}>
            <Eyebrow>{deviceLabel()}</Eyebrow>
            <Field label={t('bench.model')}>
              {downloaded.length === 0 && <T muted>{t('bench.noModel')}</T>}
              {downloaded.map((m) => (
                <Chip key={m.id} label={`${m.name} ${m.quant}`} selected={m.id === modelId} onPress={() => setModelId(m.id)} />
              ))}
            </Field>
            <Field label={t('bench.reps')}>
              {[1, 3, 5].map((n) => (
                <Chip key={n} label={`${n}×`} selected={reps === n} onPress={() => setReps(n)} />
              ))}
            </Field>
            <Field label={t('bench.maxTokens')}>
              {[64, 128, 256].map((n) => (
                <Chip key={n} label={String(n)} selected={maxTokens === n} onPress={() => setMaxTokens(n)} />
              ))}
            </Field>
            <Field label={t('bench.lang')}>
              {BENCH_LANGS.map((l) => (
                <Chip key={l.code} label={l.label} selected={langs[l.code]} onPress={() => setLangs((s) => ({ ...s, [l.code]: !s[l.code] }))} />
              ))}
            </Field>
            <Divider />
            {running ? (
              <View style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
                  <T number size={40}>
                    {progress.done}
                    <T serif italic size={24} color={c.accent}>{` / ${progress.total}`}</T>
                  </T>
                  <T size={12} muted>
                    {progress.current ? t('bench.current', progress.current) : t('bench.loading')}
                  </T>
                </View>
                <ProgressLine value={progress.done / Math.max(progress.total, 1)} height={4} />
                <Button title={t('bench.stop')} icon="stop" variant="danger" onPress={() => (stopRef.current = true)} />
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                <Button title={t('bench.start')} iconRight="arrow-forward" onPress={start} disabled={!downloaded.length} />
                <T size={12} faint style={{ textAlign: 'center' }}>
                  {t('bench.summary', { p: promptCount, r: reps, n: promptCount * reps })}
                </T>
              </View>
            )}
          </Card>
          <SectionTitle
            right={
              runs.length > 0 && (
                <Button
                  title="CSV"
                  iconRight="arrow-up-outline"
                  small
                  variant="outline"
                  onPress={() => exportCsv(t('bench.csvDialog')).catch((e) => Alert.alert(t('bench.exportTitle'), String(e)))}
                />
              )
            }
          >
            {t('bench.results')}
          </SectionTitle>
        </View>
      }
      ListEmptyComponent={
        <T muted style={{ marginTop: 10 }}>
          {t('bench.noResults')}
        </T>
      }
      renderItem={({ item }) => {
        const m = getModel(item.model_id);
        return (
          <Pressable
            style={styles.run}
            onLongPress={() =>
              Alert.alert(t('bench.deleteRun'), `${m?.name ?? item.model_id} · ${t('bench.runs', { n: item.n })}`, [
                { text: t('common.cancel'), style: 'cancel' },
                { text: t('common.delete'), style: 'destructive', onPress: () => (deleteRun(item.run_id), setRuns(listRuns())) },
              ])
            }
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              {m && <FamilyMark family={m.family} size={36} />}
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <T size={15} weight="semibold">
                    {m?.name ?? item.model_id}
                  </T>
                  <Badge label={item.quant} />
                </View>
                <T size={12} muted>
                  {new Date(item.started).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' })} · {t('bench.runs', { n: item.n })}
                </T>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 14 }}>
              <T number size={56}>
                {item.avg_gen_tps.toFixed(1)}
              </T>
              <T serif italic size={22} color={c.accent}>
                {t('bench.genSpeed')}
              </T>
            </View>
            <ProgressLine value={item.avg_gen_tps / fastest} height={4} />
            <View style={styles.metrics}>
              <Metric label={t('bench.load')} value={`${item.load_ms}`} unit="ms" />
              <View style={[styles.vline, { backgroundColor: c.border }]} />
              <Metric label={t('bench.ttft')} value={`${Math.round(item.avg_ttft)}`} unit="ms" />
              <View style={[styles.vline, { backgroundColor: c.border }]} />
              <Metric label={t('bench.prefill')} value={item.avg_prompt_tps.toFixed(0)} unit="t/s" />
            </View>
          </Pressable>
        );
      }}
    />
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Eyebrow>{label}</Eyebrow>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
    </View>
  );
}

function Metric({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Eyebrow>{label}</Eyebrow>
      <T number size={28}>
        {value}
        <T size={12} muted>{` ${unit}`}</T>
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  run: { paddingVertical: 20, gap: 8 },
  metrics: { flexDirection: 'row', marginTop: 10, gap: 12 },
  vline: { width: StyleSheet.hairlineWidth },
});

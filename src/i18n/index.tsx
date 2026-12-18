import { getLocales } from 'expo-localization';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { getSetting, setSetting } from '../db/database';
import { en, type TranslationKey } from './en';
import { pl } from './pl';
import { tr } from './tr';

// UI languages. English is the primary language; Polish and Turkish are options.
export type Lang = 'en' | 'pl' | 'tr';
export type LangSetting = Lang | 'system';

export const LANGUAGES: { code: Lang; name: string; flag: string }[] = [
  { code: 'en', name: 'English', flag: '🇬🇧' },
  { code: 'pl', name: 'Polski', flag: '🇵🇱' },
  { code: 'tr', name: 'Türkçe', flag: '🇹🇷' },
];

const DICTS = { en, pl, tr };
const BCP47: Record<Lang, string> = { en: 'en-GB', pl: 'pl-PL', tr: 'tr-TR' };

function resolve(setting: LangSetting): Lang {
  if (setting !== 'system') return setting;
  const device = getLocales()[0]?.languageCode;
  return device === 'pl' || device === 'tr' ? device : 'en';
}

export function translate(lang: Lang, key: TranslationKey, params?: Record<string, string | number>) {
  let s = DICTS[lang][key] ?? en[key];
  if (params) for (const [k, v] of Object.entries(params)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

type Ctx = {
  lang: Lang;
  setting: LangSetting;
  locale: string; // BCP-47 tag for dates and numbers
  setLanguage: (s: LangSetting) => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
};

const I18nContext = createContext<Ctx | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [setting, setSettingState] = useState<LangSetting>(() => (getSetting('language') as LangSetting) ?? 'en');
  const lang = resolve(setting);

  const setLanguage = useCallback((s: LangSetting) => {
    setSetting('language', s);
    setSettingState(s);
  }, []);

  const value = useMemo<Ctx>(
    () => ({ lang, setting, locale: BCP47[lang], setLanguage, t: (key, params) => translate(lang, key, params) }),
    [lang, setting, setLanguage],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const v = useContext(I18nContext);
  if (!v) throw new Error('useI18n must be used inside I18nProvider');
  return v;
}

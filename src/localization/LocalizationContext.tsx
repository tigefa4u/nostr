import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { MESSAGES, type TranslationKey } from './registry';
import type { Language, Locale } from './types';

const STORAGE_KEY = 'catatan.language';

export interface LocalizationValue {
  language: Language;
  locale: Locale;
  setLanguage: (language: Language) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
}

export type Translate = LocalizationValue['t'];

const LocalizationContext = createContext<LocalizationValue | null>(null);

function readLanguage(): Language {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'id' || stored === 'en') return stored;
  } catch {
    // localStorage can be blocked; fall back to Indonesian.
  }
  return 'id';
}

function updateMeta(selector: string, content: string) {
  const element = document.querySelector(selector);
  if (element) element.setAttribute('content', content);
}

export function LocalizationProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(readLanguage);
  const locale: Locale = language === 'en' ? 'en-US' : 'id-ID';

  useEffect(() => {
    const messages = MESSAGES[language];
    document.documentElement.lang = language;
    updateMeta('meta[name="description"]', messages['meta.description']);
    updateMeta('meta[property="og:locale"]', language === 'en' ? 'en_US' : 'id_ID');
    updateMeta('meta[property="og:title"]', messages['meta.title']);
    updateMeta('meta[property="og:description"]', messages['meta.description']);
    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Ignore blocked storage.
    }
  }, [language]);

  const setLanguage = useCallback((next: Language) => setLanguageState(next), []);

  const t = useCallback<LocalizationValue['t']>(
    (key, vars) => {
      const template = MESSAGES[language][key];
      if (!vars) return template;
      return template.replace(/\{(\w+)\}/g, (match, name: string) =>
        name in vars ? String(vars[name]) : match,
      );
    },
    [language],
  );

  const value = useMemo<LocalizationValue>(
    () => ({ language, locale, setLanguage, t }),
    [language, locale, setLanguage, t],
  );

  return <LocalizationContext.Provider value={value}>{children}</LocalizationContext.Provider>;
}

export function useLocalization(): LocalizationValue {
  const value = useContext(LocalizationContext);
  if (!value) throw new Error('useLocalization must be used within LocalizationProvider');
  return value;
}

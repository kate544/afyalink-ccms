// Holds the chosen language (English / Swahili), remembers it between visits,
// and exposes t(key, vars) to any component.
//
// forceEnglish: the doctor dashboard is English-only. When it is shown, the
// provider reports English regardless of the saved preference (the preference
// itself is kept, so the patient's choice survives a doctor logging in on the
// same browser).

import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';
import { translate } from './translations';

const STORAGE_KEY = 'afyalink-lang';
const LanguageContext = createContext(null);

export function LanguageProvider({ children, forceEnglish = false }) {
  const [preferred, setPreferred] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'sw' ? 'sw' : 'en';
    } catch {
      return 'en';
    }
  });

  const lang = forceEnglish ? 'en' : preferred;

  const setLang = useCallback((next) => {
    const value = next === 'sw' ? 'sw' : 'en';
    setPreferred(value);
    try {
      localStorage.setItem(STORAGE_KEY, value);
    } catch {
      // Ignore: the choice still applies for this session.
    }
  }, []);

  const t = useCallback((key, vars) => translate(lang, key, vars), [lang]);

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  // Outside a provider, behave as English so a component never crashes.
  if (!ctx) {
    return { lang: 'en', setLang: () => {}, t: (key, vars) => translate('en', key, vars) };
  }
  return ctx;
}
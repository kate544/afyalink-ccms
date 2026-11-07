// English / Kiswahili switch. Each button carries its own lang attribute so a
// screen reader pronounces "Kiswahili" correctly even while the page is in
// English. Colours match TextSizeControl and clear WCAG AA contrast.

import React from 'react';
import { useLanguage } from '../../i18n/LanguageContext';

const OPTIONS = [
  { id: 'en', label: 'English', htmlLang: 'en' },
  { id: 'sw', label: 'Kiswahili', htmlLang: 'sw' },
];

export default function LanguageToggle() {
  const { lang, setLang, t } = useLanguage();

  return (
    <div
      role="group"
      aria-label={t('lang.label')}
      style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
    >
      <span style={{ color: '#d0d5dd', fontSize: '0.75rem', marginRight: '0.15rem' }}>{t('lang.label')}</span>
      {OPTIONS.map((option) => {
        const active = lang === option.id;
        return (
          <button
            key={option.id}
            type="button"
            lang={option.htmlLang}
            onClick={() => setLang(option.id)}
            aria-pressed={active}
            style={{
              minHeight: '2.4rem',
              padding: '0 0.7rem',
              borderRadius: '6px',
              cursor: 'pointer',
              fontWeight: 'bold',
              fontSize: '0.8rem',
              background: active ? '#1565c0' : 'transparent',
              color: active ? '#ffffff' : '#e5e7eb',
              border: active ? '2px solid #ffffff' : '2px solid #6b7280',
            }}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
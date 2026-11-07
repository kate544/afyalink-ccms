// Problem 3 (digital exclusion): much of the dashboard text is 0.72–0.85rem,
// which is small for the elderly and visually impaired users this system
// targets. This control scales the WHOLE interface by changing the root font
// size, so every rem-based size (including the inline styles) follows it, and
// it remembers the choice between visits.

import React, { useState, useEffect } from 'react';
import { useLanguage } from '../../i18n/LanguageContext';

const STORAGE_KEY = 'afyalink-text-size';

export const TEXT_SIZES = [
  { id: 'normal', name: 'Normal', percent: 100, glyphPx: 14 },
  { id: 'large', name: 'Large', percent: 125, glyphPx: 18 },
  { id: 'xlarge', name: 'Extra large', percent: 150, glyphPx: 23 },
];

export const applyTextSize = (id) => {
  const size = TEXT_SIZES.find((s) => s.id === id) || TEXT_SIZES[0];
  document.documentElement.style.fontSize = `${size.percent}%`;
};

// Called once at startup (App.jsx) so the saved size is applied before the
// first paint, including on the login screen.
export const applySavedTextSize = () => {
  let saved = 'normal';
  try {
    saved = localStorage.getItem(STORAGE_KEY) || 'normal';
  } catch {
    // localStorage unavailable: fall back to the default size.
  }
  applyTextSize(saved);
};

export default function TextSizeControl() {
  const { t } = useLanguage();
  const [current, setCurrent] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) || 'normal';
    } catch {
      return 'normal';
    }
  });

  useEffect(() => {
    applyTextSize(current);
    try {
      localStorage.setItem(STORAGE_KEY, current);
    } catch {
      // Ignore: the size still applies for this session.
    }
  }, [current]);

  return (
    <div
      role="group"
      aria-label={t('textsize.group')}
      style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
    >
      <span style={{ color: '#d0d5dd', fontSize: '0.75rem', marginRight: '0.15rem' }}>{t('textsize.group')}</span>
      {TEXT_SIZES.map((size) => {
        const active = current === size.id;
        return (
          <button
            key={size.id}
            type="button"
            onClick={() => setCurrent(size.id)}
            aria-pressed={active}
            aria-label={t(`textsize.${size.id}`)}
            title={t(`textsize.${size.id}`)}
            style={{
              minWidth: '2.4rem',
              minHeight: '2.4rem',
              padding: '0 0.4rem',
              borderRadius: '6px',
              cursor: 'pointer',
              fontWeight: 'bold',
              fontSize: `${size.glyphPx}px`,
              lineHeight: 1,
              // White on #1565c0 and #e5e7eb on near-black both clear WCAG AA (4.5:1).
              background: active ? '#1565c0' : 'transparent',
              color: active ? '#ffffff' : '#e5e7eb',
              border: active ? '2px solid #ffffff' : '2px solid #6b7280',
            }}
          >
            A
          </button>
        );
      })}
    </div>
  );
}
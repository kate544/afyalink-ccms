import React, { useState, useEffect } from 'react';
import styles from './ThemeToggle.module.css';
import { useLanguage } from '../../i18n/LanguageContext';

const STORAGE_KEY = 'theme';

function getInitialTheme() {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark';
  } catch (e) {
    return 'dark';
  }
}

export default function ThemeToggle() {
  const { t } = useLanguage();
  const [theme, setTheme] = useState(getInitialTheme);

  // Apply the theme to <html> and remember the choice
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch (e) {
      /* storage unavailable, the choice just won't persist */
    }
  }, [theme]);

  return (
    <div className={styles.group} role="group" aria-label={t('login.theme')}>
      <button
        type="button"
        aria-pressed={theme === 'light'}
        className={`${styles.option} ${theme === 'light' ? styles.active : ''}`}
        onClick={() => setTheme('light')}
      >
        ☀️ {t('Light')}
      </button>
      <button
        type="button"
        aria-pressed={theme === 'dark'}
        className={`${styles.option} ${theme === 'dark' ? styles.active : ''}`}
        onClick={() => setTheme('dark')}
      >
        🌙 {t('Dark')}
      </button>
    </div>
  );
}
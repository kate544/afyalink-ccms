// Renders the in-page messages created by notify(). It is mounted once, in
// App.jsx, so it also works on the login screen.
//
// Accessibility choices:
//  - Two always-present live regions: errors/warnings use role="alert"
//    (announced immediately); everything else uses role="status" (announced
//    politely). Live regions must already be in the page when content is
//    added, which is why they are rendered even when empty.
//  - Errors and warnings stay until the user dismisses them. WCAG asks that
//    time limits be avoidable, and an error that vanishes can be missed.
//  - Success messages clear after 8 seconds and can also be dismissed.

import React, { useState, useEffect, useRef } from 'react';
import { subscribe } from '../../utils/notify';
import { useLanguage } from '../../i18n/LanguageContext';

const ACCENT = { success: '#4caf50', warning: '#ffb300', error: '#ff5252' };
const ICON = { success: '✓', warning: '!', error: '✕' };
const SUCCESS_MS = 8000;
const MAX_VISIBLE = 4;

export default function ToastHost() {
  const { t } = useLanguage();
  const [toasts, setToasts] = useState([]);
  const timers = useRef([]);

  const remove = (id) => setToasts((prev) => prev.filter((t) => t.id !== id));

  useEffect(() => {
    const unsubscribe = subscribe((toast) => {
      setToasts((prev) => [toast, ...prev].slice(0, MAX_VISIBLE));
      if (toast.type === 'success') {
        timers.current.push(setTimeout(() => remove(toast.id), SUCCESS_MS));
      }
    });
    return () => {
      unsubscribe();
      timers.current.forEach(clearTimeout);
    };
  }, []);

  const renderToast = (toast) => (
    <div
      key={toast.id}
      style={{
        background: '#1b1d27',
        color: '#ffffff',
        border: `2px solid ${ACCENT[toast.type]}`,
        borderLeft: `8px solid ${ACCENT[toast.type]}`,
        borderRadius: '8px',
        padding: '0.8rem 1rem',
        display: 'flex',
        gap: '0.8rem',
        alignItems: 'flex-start',
        boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
      }}
    >
      <span aria-hidden="true" style={{ color: ACCENT[toast.type], fontWeight: 'bold', fontSize: '1.1rem' }}>
        {ICON[toast.type]}
      </span>
      <span style={{ flex: 1, fontSize: '0.95rem', lineHeight: 1.4, whiteSpace: 'pre-line' }}>
        {toast.message}
      </span>
      <button
        type="button"
        onClick={() => remove(toast.id)}
        aria-label={t('toast.dismiss')}
        style={{
          background: 'transparent',
          color: '#ffffff',
          border: '1px solid #9aa1b3',
          borderRadius: '6px',
          minWidth: '2rem',
          minHeight: '2rem',
          cursor: 'pointer',
          fontSize: '1rem',
        }}
      >
        ✕
      </button>
    </div>
  );

  const urgent = toasts.filter((t) => t.type !== 'success');
  const routine = toasts.filter((t) => t.type === 'success');

  return (
    <div
      style={{
        position: 'fixed',
        top: '1rem',
        right: '1rem',
        zIndex: 3000,
        width: 'min(28rem, 92vw)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.6rem',
      }}
    >
      <div role="alert" aria-live="assertive" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        {urgent.map(renderToast)}
      </div>
      <div role="status" aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        {routine.map(renderToast)}
      </div>
    </div>
  );
}
import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import styles from './Footer.module.css';

// ✏️ Change these to your real support details
const SUPPORT_EMAIL = 'support@afyalink.co.ke';
const SUPPORT_PHONE = '+254 780 170 460';
const SUPPORT_HOURS = 'Mon – Fri, 8:00 AM – 6:00 PM (EAT)';
const LAST_UPDATED = 'November 2026';

/* ------------------------------------------------------------------ */
/* Legal content                                                       */
/* ------------------------------------------------------------------ */
const PRIVACY = [
  {
    h: '1. Information we collect',
    p: 'Account details (name, email and role), the health readings you log (blood pressure, peak flow, SpO2, blood glucose), medication and dose adherence, symptom notes, care plans written by your doctor, SOS alerts, and payment references.',
  },
  {
    h: '2. How we use it',
    p: 'To let your care team monitor your condition, show you trends, send medication reminders and SOS notifications, process refill requests, and provide telehealth sessions and payments.',
  },
  {
    h: '3. Who can see your data',
    p: 'Your data is visible to you and to the clinicians responsible for your care. We do not sell your personal data or use it for advertising.',
  },
  {
    h: '4. Third-party services',
    p: 'Some features rely on trusted providers: Safaricom M-Pesa and Paystack for payments, an SMS provider for reminders and alerts, and Jitsi for video consultations. They only receive what is needed to deliver their service.',
  },
  {
    h: '5. Security and retention',
    p: 'Access is protected by authenticated sessions and role-based permissions. We keep health records for as long as needed to provide care and meet legal obligations, then delete or anonymise them.',
  },
  {
    h: '6. Your choices',
    p: `You can ask to access, correct or delete your data at any time by contacting ${SUPPORT_EMAIL}. See the Kenya DPA 2019 notice for your full rights.`,
  },
];

const TERMS = [
  {
    h: '1. About the service',
    p: 'AfyaLink CCMS is a connected chronic care management platform that helps patients record vital signs and medication use, and helps doctors monitor and respond.',
  },
  {
    h: '2. Not for emergencies',
    p: 'AfyaLink is a monitoring tool and does not replace emergency medical care. In an emergency, call 999 or 112 or go to the nearest facility immediately. The SOS button alerts your care team but does not guarantee a response time.',
  },
  {
    h: '3. Your account',
    p: 'Keep your login details private and provide accurate information. You are responsible for activity under your account. Tell us at once if you suspect unauthorised access.',
  },
  {
    h: '4. Medical information',
    p: 'Care plans, prescriptions and advice come from your treating doctor. Information shown in the app is not a diagnosis. Never change or stop medication without speaking to your doctor.',
  },
  {
    h: '5. Payments',
    p: 'Consultation fees are shown before you pay. Payments are processed by M-Pesa or Paystack, and receipts appear in your payment history.',
  },
  {
    h: '6. Acceptable use',
    p: 'Do not misuse the platform, submit false readings, attempt to access other users’ data, or interfere with the service.',
  },
  {
    h: '7. Availability and liability',
    p: 'We work to keep the service available but cannot promise uninterrupted access. To the extent permitted by law, AfyaLink Health Systems is not liable for losses arising from service interruptions or reliance on app content in place of professional medical advice.',
  },
  {
    h: '8. Changes and governing law',
    p: 'We may update these terms and will show the latest version here. These terms are governed by the laws of Kenya.',
  },
];

const DPA = [
  {
    h: 'Our commitment',
    p: 'AfyaLink Health Systems processes personal data in line with the Kenya Data Protection Act, 2019. Health information is sensitive personal data, so we apply extra care to how it is collected, stored and shared.',
  },
  {
    h: 'Your rights as a data subject',
    list: [
      'To be informed about how your data is used',
      'To access the personal data we hold about you',
      'To object to the processing of your data',
      'To have inaccurate or misleading data corrected',
      'To have inaccurate or misleading data deleted',
    ],
  },
  {
    h: 'How we process your data',
    p: 'We only collect data needed to deliver care, use it for the purposes described in our Privacy Policy, limit access to people involved in your care, and protect it with appropriate security measures.',
  },
  {
    h: 'Exercising your rights',
    p: `Send your request to ${SUPPORT_EMAIL}. If you are not satisfied with our response, you have the right to lodge a complaint with the Office of the Data Protection Commissioner (ODPC) in Kenya.`,
  },
];

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
const getSavedUser = () => {
  try {
    return JSON.parse(localStorage.getItem('user')) || {};
  } catch {
    return {};
  }
};

function LegalBody({ sections }) {
  return (
    <>
      <p className={styles.updated}>Last updated: {LAST_UPDATED}</p>
      {sections.map((s) => (
        <section key={s.h} className={styles.section}>
          <h4>{s.h}</h4>
          {s.p && <p>{s.p}</p>}
          {s.list && (
            <ul>
              {s.list.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </>
  );
}

function ContactBody() {
  const saved = getSavedUser();
  const [name, setName] = useState(saved.name || '');
  const [email, setEmail] = useState(saved.email || '');
  const [topic, setTopic] = useState('Technical problem');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    const subject = `[AfyaLink Support] ${topic}`;
    const body = `Name: ${name}\nEmail: ${email}\nTopic: ${topic}\n\n${message}`;
    window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setSent(true);
  };

  return (
    <>
      <div className={styles.contactCards}>
        <div className={styles.contactCard}>
          <span>✉️ Email</span>
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
        </div>
        <div className={styles.contactCard}>
          <span>📞 Phone</span>
          <a href={`tel:${SUPPORT_PHONE.replace(/\s+/g, '')}`}>{SUPPORT_PHONE}</a>
        </div>
        <div className={styles.contactCard}>
          <span>🕒 Hours</span>
          <strong>{SUPPORT_HOURS}</strong>
        </div>
      </div>

      <div className={styles.emergencyNote}>
        🚨 Medical emergency? Use the SOS button in your dashboard or call <strong>999</strong> / <strong>112</strong>. Support cannot respond to emergencies.
      </div>

      <form onSubmit={handleSubmit} className={styles.form}>
        <div className={styles.formRow}>
          <div>
            <label htmlFor="sup-name">Your name</label>
            <input id="sup-name" type="text" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <label htmlFor="sup-email">Your email</label>
            <input id="sup-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
        </div>

        <label htmlFor="sup-topic">Topic</label>
        <select id="sup-topic" value={topic} onChange={(e) => setTopic(e.target.value)}>
          <option>Technical problem</option>
          <option>Account or login</option>
          <option>Payments</option>
          <option>Prescriptions or refills</option>
          <option>Data privacy request</option>
          <option>Other</option>
        </select>

        <label htmlFor="sup-msg">How can we help?</label>
        <textarea id="sup-msg" rows="4" value={message} onChange={(e) => setMessage(e.target.value)} required />

        <button type="submit" className={styles.primaryBtn}>Send message</button>
        {sent && (
          <p className={styles.sentNote}>
            Your email app should now open with your message ready to send. If nothing opens, email us directly at {SUPPORT_EMAIL}.
          </p>
        )}
      </form>
    </>
  );
}

const MODALS = {
  privacy: { title: '🔒 Privacy Policy', render: () => <LegalBody sections={PRIVACY} /> },
  terms: { title: '📄 Terms of Service', render: () => <LegalBody sections={TERMS} /> },
  support: { title: '💬 Contact Support', render: () => <ContactBody /> },
  'data-protection': { title: '🇰🇪 Kenya Data Protection Act, 2019', render: () => <LegalBody sections={DPA} /> },
};

/* ------------------------------------------------------------------ */
/* Footer                                                              */
/* ------------------------------------------------------------------ */
export default function Footer({ onNavigate }) {
  const [activeModal, setActiveModal] = useState(null);
  const closeBtnRef = useRef(null);

  const open = (page) => {
    setActiveModal(page);
    if (onNavigate) onNavigate(page); // optional hook, safe to ignore
  };
  const close = () => setActiveModal(null);

  // Escape to close, lock page scroll while a pop-up is open
  useEffect(() => {
    if (!activeModal) return undefined;
    const onKey = (e) => e.key === 'Escape' && close();
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtnRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [activeModal]);

  const modal = activeModal ? MODALS[activeModal] : null;

  return (
    <>
      <footer className={styles.footer}>
        <div className={styles.inner}>
          <div className={styles.top}>
            <div className={styles.brand}>
              <span className={styles.brandName}>AfyaLink CCMS</span>
              <span className={styles.tagline}>Connected Chronic Care Management</span>
            </div>

            <nav className={styles.links} aria-label="Footer">
              <button type="button" onClick={() => open('privacy')} className={styles.link}>Privacy Policy</button>
              <button type="button" onClick={() => open('terms')} className={styles.link}>Terms of Service</button>
              <button type="button" onClick={() => open('support')} className={styles.link}>Contact Support</button>
              <button type="button" onClick={() => open('data-protection')} className={styles.link}>Kenya DPA 2019</button>
            </nav>
          </div>

          <div className={styles.bottom}>
            <div>&copy; {new Date().getFullYear()} AfyaLink Health Systems. All rights reserved.</div>
            <div className={styles.disclaimer}>
              AfyaLink is a monitoring tool and does not replace emergency medical interventions.
            </div>
          </div>
        </div>
      </footer>

      {modal &&
        createPortal(
          <div className={styles.overlay} onClick={close}>
            <div
              className={styles.modal}
              role="dialog"
              aria-modal="true"
              aria-label={modal.title}
              onClick={(e) => e.stopPropagation()}
            >
              <div className={styles.modalHeader}>
                <h3>{modal.title}</h3>
                <button ref={closeBtnRef} type="button" className={styles.closeBtn} onClick={close} aria-label="Close">
                  ✕
                </button>
              </div>
              <div className={styles.modalBody}>{modal.render()}</div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
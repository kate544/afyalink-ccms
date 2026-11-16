import React, { useState, useEffect } from 'react';
import Login from './Components/Login/Login';
import PatientDashboard from './Components/PatientDashboard/PatientDashboard';
import DoctorDashboard from './Components/DoctorDashboard/DoctorDashboard';
import AdminDashboard from './Components/AdminDashboard/AdminDashboard'; // 🆕 Added Admin import
import { applySavedTextSize } from './Components/TextSizeControl/TextSizeControl';
import ToastHost from './Components/ToastHost/ToastHost';
import { LanguageProvider } from './i18n/LanguageContext';
import Footer from './Components/Footer/Footer'; // 🆕 Added Footer import

// Apply the saved text size before the first paint (also covers the login screen).
applySavedTextSize();

// Reads the role out of the JWT payload. The backend signs { id, role } into
// every token, so this is the authoritative answer to "what can this token
// actually do?". Returns null for tokens issued before role was signed in,
// or anything that can't be decoded.
const decodeTokenRole = (token) => {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)).role || null;
  } catch {
    return null;
  }
};

const clearStoredSession = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
};

export default function App() {
  const [session, setSession] = useState(() => {
    const savedUser = localStorage.getItem('user');
    const savedToken = localStorage.getItem('token');
    if (!savedUser || !savedToken) return null;

    try {
      const parsed = JSON.parse(savedUser);

      // FIX: if the saved user says "patient" but the token says "doctor"
      // (or vice versa), the two came from different logins. Showing a
      // dashboard here means every API call gets a 403 "Required role: ...".
      // Drop the mismatched session and make the user log in cleanly.
      const tokenRole = decodeTokenRole(savedToken);
      if (tokenRole && parsed.role !== tokenRole) {
        clearStoredSession();
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  });

  //  FIX: localStorage is shared by every tab on this origin. If another
  // tab logs in or out (e.g. the doctor dashboard open next to the patient
  // one), this tab's token silently changes under it. Reload so this tab
  // re-syncs to whoever is actually logged in, instead of keeping a stale UI.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === 'token' || e.key === 'user') {
        window.location.reload();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const handleLoginSuccess = (userSession) => {
    const rawEmail = userSession.email || '';
    const derivedName = userSession.name || rawEmail.split('@')[0].replace(/[\._]/g, ' ');

    // FIX: prefer the role in the token over a defaulted 'patient'. If the
    // login screen ever passes along an object without a role, defaulting to
    // 'patient' would render the patient UI for a doctor's token.
    const token = userSession.token || localStorage.getItem('token');
    const tokenRole = token ? decodeTokenRole(token) : null;

    const newSession = {
      email: rawEmail,
      name: derivedName,
      role: tokenRole || userSession.role || 'patient'
    };

    if (userSession.token) {
      localStorage.setItem('token', userSession.token);
    }
    localStorage.setItem('user', JSON.stringify(newSession));

    setSession(newSession);
  };

  const handleSignOut = () => {
    clearStoredSession();
    setSession(null);
  };

  const handleFooterNavigate = (page) => {
    // TODO: replace with real routing / modals for these pages
    console.log(`Footer navigate: ${page}`);
  };

  // The doctor/admin dashboards are English-only, so the language provider reports
  // English whenever they are shown. The patient's saved choice is kept.
  const forceEnglish = !!session && session.role !== 'patient';

  return (
    <LanguageProvider forceEnglish={forceEnglish}>
      <ToastHost />
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <div style={{ flex: 1 }}>
          {!session ? (
            <Login onLoginSuccess={handleLoginSuccess} />
          ) : session.role === 'patient' ? (
            <PatientDashboard
              userEmail={session.email}
              userName={session.name}
              onSignOut={handleSignOut}
            />
          ) : session.role === 'doctor' ? (
            <DoctorDashboard
              userEmail={session.email}
              userName={session.name}
              onSignOut={handleSignOut}
            />
          ) : (
            <AdminDashboard
              userEmail={session.email}
              onSignOut={handleSignOut}
            />
          )}
        </div>

        {/* Shown on every screen (login + all dashboards) */}
        <div style={{ width: '100%', maxWidth: '1200px', margin: '0 auto', padding: '0 1rem 1rem', boxSizing: 'border-box' }}>
          <Footer onNavigate={handleFooterNavigate} />
        </div>
      </div>
    </LanguageProvider>
  );
}
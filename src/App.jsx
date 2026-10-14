// src/App.jsx
import React, { useState, useEffect } from 'react';
import Login from './Components/Login/Login';
import PatientDashboard from './Components/PatientDashboard/PatientDashboard';
import DoctorDashboard from './Components/DoctorDashboard/DoctorDashboard';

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

      // 🔧 FIX: if the saved user says "patient" but the token says "doctor"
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

  // 🔧 FIX: localStorage is shared by every tab on this origin. If another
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

    // 🔧 FIX: prefer the role in the token over a defaulted 'patient'. If the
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

  if (!session) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div>
      {session.role === 'patient' ? (
        <PatientDashboard
          userEmail={session.email}
          userName={session.name}
          onSignOut={handleSignOut}
        />
      ) : (
        <DoctorDashboard
          userEmail={session.email}
          userName={session.name}
          onSignOut={handleSignOut}
        />
      )}
    </div>
  );
}
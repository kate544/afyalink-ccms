import React, { useState, useEffect } from 'react';
import styles from './Login.module.css';
import API from '../../utils/api';
import { useLanguage } from '../../i18n/LanguageContext';
import LanguageToggle from '../LanguageToggle/LanguageToggle';
import TextSizeControl from '../TextSizeControl/TextSizeControl';

export default function Login({ onLoginSuccess }) {
  const { t, lang } = useLanguage();

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [role, setRole] = useState('patient');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [specialty, setSpecialty] = useState('Primary Care');
  const [assignedDoctorId, setAssignedDoctorId] = useState('');

  const [doctors, setDoctors] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Fetch doctors for patient registration
  useEffect(() => {
    if (mode === 'register' && role === 'patient') {
      API.get('/auth/doctors')
        .then((res) => setDoctors(res.data))
        .catch(() => setDoctors([]));
    }
  }, [mode, role]);

  const resetError = () => setError('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    resetError();
    setLoading(true);

    try {
      let response;

      if (mode === 'login') {
        response = await API.post('/auth/login', { email, password });
      } else {
        const payload = {
          name,
          email,
          password,
          phoneNumber,
          role,
          ...(role === 'doctor' ? { specialty } : {}),
          ...(role === 'patient' && assignedDoctorId ? { assignedDoctorId } : {}),
        };
        response = await API.post('/auth/register', payload);
      }

      localStorage.setItem('token', response.data.token);
      localStorage.setItem('user', JSON.stringify(response.data));

      console.log('✅ Login successful!');
      console.log('👤 User:', response.data.user?.email || response.data.email);
      console.log('👤 Role:', response.data.user?.role || response.data.role);

      if (onLoginSuccess) onLoginSuccess(response.data);
    } catch (err) {
      console.error('❌ Login error:', err.response?.data);
      // Messages that come from the server stay as the server wrote them (English).
      setError(
        err.response?.data?.message ||
          err.response?.data?.error ||
          (mode === 'login' ? t('login.failedLogin') : t('login.failedRegister'))
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.authWrapper} lang={lang}>
      <div className={styles.authCard}>
        {/* Language and text-size controls sit at the top so users can adjust them BEFORE logging in. */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.8rem', justifyContent: 'space-between', marginBottom: '1.2rem' }}>
          <LanguageToggle />
          <TextSizeControl />
        </div>

        <header className={styles.authHeader}>
          <h1 className={styles.brandTitle}>AFYALINK CCMS</h1>
          <p className={styles.brandSubtitle}>{t('login.subtitle')}</p>
        </header>

        <form onSubmit={handleSubmit} className={styles.formContainer}>
          {/* Role Configuration Segment Button Selector */}
          <div className={styles.roleSelectorRow}>
            <button
              type="button"
              aria-pressed={role === 'patient'}
              className={`${styles.roleTab} ${role === 'patient' ? styles.activeTab : ''}`}
              onClick={() => { setRole('patient'); resetError(); }}
            >
              {t('login.tabPatient')}
            </button>
            <button
              type="button"
              aria-pressed={role === 'doctor'}
              className={`${styles.roleTab} ${role === 'doctor' ? styles.activeTab : ''}`}
              onClick={() => { setRole('doctor'); resetError(); }}
            >
              {t('login.tabDoctor')}
            </button>
            {/* 🆕 Added Admin Tab */}
            <button
              type="button"
              aria-pressed={role === 'admin'}
              className={`${styles.roleTab} ${role === 'admin' ? styles.activeTab : ''}`}
              onClick={() => { setRole('admin'); resetError(); }}
            >
              Admin
            </button>
          </div>

          {/* role="alert" makes screen readers announce a failed login immediately */}
          {error && <p className={styles.errorText} role="alert">❌ {error}</p>}

          {/* Registration-only fields */}
          {mode === 'register' && (
            <div className={styles.inputGroup}>
              <label className={styles.inputLabel} htmlFor="login-name">{t('login.fullName')}</label>
              <input
                id="login-name"
                type="text"
                autoComplete="name"
                className={styles.inputControl}
                placeholder={t('login.fullNamePh')}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
          )}

          <div className={styles.inputGroup}>
            <label className={styles.inputLabel} htmlFor="login-email">{t('login.email')}</label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              className={styles.inputControl}
              placeholder={t('login.emailPh')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          {mode === 'register' && role !== 'admin' && (
            <div className={styles.inputGroup}>
              <label className={styles.inputLabel} htmlFor="login-phone">{t('login.phone')}</label>
              <input
                id="login-phone"
                type="tel"
                autoComplete="tel"
                className={styles.inputControl}
                placeholder={t('login.phonePh')}
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                required
              />
            </div>
          )}

          <div className={styles.inputGroup}>
            <label className={styles.inputLabel} htmlFor="login-password">
              {role === 'doctor' ? t('login.passwordDoctor') : t('login.password')}
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              className={styles.inputControl}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {mode === 'register' && role === 'doctor' && (
            <div className={styles.inputGroup}>
              <label className={styles.inputLabel} htmlFor="login-specialty">{t('login.specialty')}</label>
              <input
                id="login-specialty"
                type="text"
                className={styles.inputControl}
                placeholder={t('login.specialtyPh')}
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
              />
            </div>
          )}

          {mode === 'register' && role === 'patient' && (
            <div className={styles.inputGroup}>
              <label className={styles.inputLabel} htmlFor="login-doctor">{t('login.assign')}</label>
              <select
                id="login-doctor"
                className={styles.inputControl}
                value={assignedDoctorId}
                onChange={(e) => setAssignedDoctorId(e.target.value)}
              >
                <option value="">{t('login.noDoctor')}</option>
                {doctors.map((doc) => (
                  <option key={doc._id} value={doc._id}>
                    {doc.name} ({doc.specialty || t('login.doctorFallback')})
                  </option>
                ))}
              </select>
            </div>
          )}

          <button type="submit" className={styles.submitBtn} disabled={loading}>
            {loading
              ? t('login.wait')
              : mode === 'login'
              ? t('login.submitLogin')
              : t('login.submitRegister')}
          </button>

          {/* 🆕 Hide register toggle for admin since public admin registration is blocked */}
          {role !== 'admin' && (
            <button
              type="button"
              className={styles.switchModeLink}
              onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); resetError(); }}
            >
              {mode === 'login' ? t('login.switchToRegister') : t('login.switchToLogin')}
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
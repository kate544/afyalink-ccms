import React, { useState, useEffect } from 'react';
import styles from './Login.module.css';
import API from '../../utils/api';

export default function Login({ onLoginSuccess }) {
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
      setError(err.response?.data?.message || `${mode === 'login' ? 'Login' : 'Registration'} failed`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.authWrapper}>
      <div className={styles.authCard}>
        <header className={styles.authHeader}>
          <h1 className={styles.brandTitle}>AFYALINK CCMS</h1>
          <p className={styles.brandSubtitle}>Chronic Care Management System Gateway</p>
        </header>

        <form onSubmit={handleSubmit} className={styles.formContainer}>
          {/* Role Configuration Segment Button Selector */}
          <div className={styles.roleSelectorRow}>
            <button
              type="button"
              className={`${styles.roleTab} ${role === 'patient' ? styles.activeTab : ''}`}
              onClick={() => { setRole('patient'); resetError(); }}
            >
              Patient Portal
            </button>
            <button
              type="button"
              className={`${styles.roleTab} ${role === 'doctor' ? styles.activeTab : ''}`}
              onClick={() => { setRole('doctor'); resetError(); }}
            >
              Medical Provider
            </button>
          </div>

          {error && <p className={styles.errorText}>❌ {error}</p>}

          {/* Registration-only fields */}
          {mode === 'register' && (
            <div className={styles.inputGroup}>
              <label className={styles.inputLabel}>Full Name</label>
              <input
                type="text"
                className={styles.inputControl}
                placeholder="Enter your full name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
          )}

          <div className={styles.inputGroup}>
            <label className={styles.inputLabel}>Email Address</label>
            <input
              type="email"
              className={styles.inputControl}
              placeholder="Enter your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          {mode === 'register' && (
            <div className={styles.inputGroup}>
              <label className={styles.inputLabel}>Phone Number</label>
              <input
                type="tel"
                className={styles.inputControl}
                placeholder="e.g., 254712345678"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                required
              />
            </div>
          )}

          <div className={styles.inputGroup}>
            <label className={styles.inputLabel}>
              {role === 'doctor' ? 'Provider Access Pin / Password' : 'Password'}
            </label>
            <input
              type="password"
              className={styles.inputControl}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {mode === 'register' && role === 'doctor' && (
            <div className={styles.inputGroup}>
              <label className={styles.inputLabel}>Specialty</label>
              <input
                type="text"
                className={styles.inputControl}
                placeholder="e.g., Primary Care, Endocrinology"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
              />
            </div>
          )}

          {mode === 'register' && role === 'patient' && (
            <div className={styles.inputGroup}>
              <label className={styles.inputLabel}>Assign a Doctor (optional)</label>
              <select
                className={styles.inputControl}
                value={assignedDoctorId}
                onChange={(e) => setAssignedDoctorId(e.target.value)}
              >
                <option value="">-- No doctor assigned yet --</option>
                {doctors.map((doc) => (
                  <option key={doc._id} value={doc._id}>
                    {doc.name} ({doc.specialty || 'Doctor'})
                  </option>
                ))}
              </select>
            </div>
          )}

          <button type="submit" className={styles.submitBtn} disabled={loading}>
            {loading
              ? '⏳ Please wait...'
              : mode === 'login'
              ? 'Secure Authorization Entry →'
              : '📝 Create Account →'}
          </button>

          <button
            type="button"
            className={styles.switchModeLink}
            onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); resetError(); }}
          >
            {mode === 'login' ? "New here? Create an account" : 'Already have an account? Log in'}
          </button>
        </form>
      </div>
    </div>
  );
}
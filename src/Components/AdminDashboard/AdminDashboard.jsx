import React, { useState, useEffect } from 'react';
import styles from './AdminDashboard.module.css';
import API from '../../utils/api';
import ThemeToggle from '../ThemeToggle/ThemeToggle';

const formatKes = (n) => `KES ${Number(n || 0).toLocaleString()}`;

const formatDateTime = (iso) =>
  new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

const PAYMENT_FILTERS = ['All', 'Completed', 'Pending', 'Failed'];

export default function AdminDashboard({ userEmail, onSignOut }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [payments, setPayments] = useState([]);
  const [paymentsLoading, setPaymentsLoading] = useState(true);
  const [paymentsError, setPaymentsError] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('All');

  const fetchUsers = async () => {
    try {
      const res = await API.get('/admin/users');
      setUsers(res.data);
    } catch (error) {
      console.error('Failed to fetch users:', error);
      alert('Failed to load users.');
    } finally {
      setLoading(false);
    }
  };

  const fetchPayments = async () => {
    try {
      // 🆕 Updated to the new admin-specific route
      const res = await API.get('/admin/payments');
      setPayments(res.data);
      setPaymentsError('');
    } catch (error) {
      console.error('Failed to fetch payments:', error);
      setPaymentsError(
        error.response
          ? `Could not load payments (server replied ${error.response.status}).`
          : 'Could not reach the server. Check that the backend is running and the /api/admin/payments route is registered.'
      );
    } finally {
      setPaymentsLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  useEffect(() => {
    fetchPayments();
    const interval = setInterval(fetchPayments, 15000);
    return () => clearInterval(interval);
  }, []);

  const handleDeleteUser = async (id, name) => {
    if (!window.confirm(`Are you sure you want to permanently delete ${name}?`)) return;

    try {
      await API.delete(`/admin/users/${id}`);
      setUsers(users.filter(u => u._id !== id));
    } catch (error) {
      alert(error.response?.data?.error || 'Failed to delete user.');
    }
  };

  const completed = payments.filter((p) => p.status === 'Completed');
  const pending = payments.filter((p) => p.status === 'Pending');
  const totalCollected = completed.reduce((sum, p) => sum + Number(p.amount || 0), 0);

  const visiblePayments =
    paymentFilter === 'All' ? payments : payments.filter((p) => p.status === paymentFilter);

  return (
    <div className={styles.pageWrapper}>
      <div className={styles.dashboardContainer}>
        <header className={styles.headerBlock}>
          <div>
            <h1 className={styles.title}>🛡️ AfyaLink Admin Console</h1>
            <p className={styles.subtitle}>System Administration & User Management</p>
          </div>
          <div className={styles.headerActions}>
            <ThemeToggle />
            <button onClick={onSignOut} className={styles.logoutBtn}>[ Sign Out ]</button>
          </div>
        </header>

        <div className={styles.userRow}>
          <span className={styles.mutedText}>Logged in as: </span>
          <strong className={styles.strongText}>{userEmail}</strong>
        </div>

        {/* Stats summary */}
        <div className={styles.statsStrip}>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Total Patients</span>
            <div className={styles.statValue} style={{ color: 'var(--badge-patient-text)' }}>
              {users.filter(u => u.role === 'patient').length}
            </div>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Medical Providers</span>
            <div className={styles.statValue} style={{ color: 'var(--badge-doctor-text)' }}>
              {users.filter(u => u.role === 'doctor').length}
            </div>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>System Admins</span>
            <div className={styles.statValue} style={{ color: 'var(--badge-admin-text)' }}>
              {users.filter(u => u.role === 'admin').length}
            </div>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>💳 Payments Collected</span>
            <div className={styles.statValue} style={{ color: 'var(--ok)', fontSize: '1.5rem' }}>
              {formatKes(totalCollected)}
            </div>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Payments (Done / Pending)</span>
            <div className={styles.statValue}>
              {completed.length} <span className={styles.statUnit}>/ {pending.length}</span>
            </div>
          </div>
        </div>

        {/* Patient payments */}
        <div className={styles.tableContainer}>
          <div className={styles.sectionHeader}>
            <h3 className={styles.sectionHeading}>💳 Patient Payments ({visiblePayments.length})</h3>
            <label className={styles.filterLabel}>
              Status{' '}
              <select
                className={styles.filterSelect}
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value)}
              >
                {PAYMENT_FILTERS.map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
            </label>
          </div>

          {paymentsError ? (
            <p className={styles.errorText}>{paymentsError}</p>
          ) : paymentsLoading ? (
            <p className={styles.mutedText}>Loading payments...</p>
          ) : visiblePayments.length === 0 ? (
            <p className={styles.mutedText}>No payments to show.</p>
          ) : (
            <div className={styles.tableScroll}>
              <table className={styles.userTable}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Patient</th>
                    <th>Method</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Reference</th>
                  </tr>
                </thead>
                <tbody>
                  {visiblePayments.map((p) => (
                    <tr key={p._id}>
                      <td>{formatDateTime(p.createdAt)}</td>
                      <td>
                        <div>{p.patient?.name || 'Deleted user'}</div>
                        {p.patient?.email && <div className={styles.cellSub}>{p.patient.email}</div>}
                      </td>
                      <td>{p.method}</td>
                      <td>{formatKes(p.amount)}</td>
                      <td>
                        <span className={`${styles.status} ${styles[`status${p.status}`]}`}>
                          {p.status}
                        </span>
                      </td>
                      <td className={styles.refCell}>{p.reference}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* System users */}
        <div className={styles.tableContainer}>
          <h3 className={styles.sectionHeading}>System Users ({users.length})</h3>

          {loading ? (
            <p className={styles.mutedText}>Loading users...</p>
          ) : (
            <div className={styles.tableScroll}>
              <table className={styles.userTable}>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Registered</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map(user => (
                    <tr key={user._id}>
                      <td>{user.name}</td>
                      <td>{user.email}</td>
                      <td>
                        <span className={`${styles.badge} ${styles[user.role]}`}>
                          {user.role.toUpperCase()}
                        </span>
                      </td>
                      <td>{new Date(user.createdAt).toLocaleDateString()}</td>
                      <td>
                        <button
                          onClick={() => handleDeleteUser(user._id, user.name)}
                          className={styles.deleteBtn}
                          disabled={user.role === 'admin'}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
import React, { useState, useEffect } from 'react';
import styles from './AdminDashboard.module.css';
import API from '../../utils/api';
import ThemeToggle from '../ThemeToggle/ThemeToggle';

const formatKes = (n) => `KES ${Number(n || 0).toLocaleString()}`;

const formatDateTime = (iso) =>
  new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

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

  // 🆕 ---- Doctor–patient assignments ----
  const doctors = users.filter((u) => u.role === 'doctor');
  const patients = users.filter((u) => u.role === 'patient');

  // assignedDoctor can arrive as a plain id or as a populated { _id, name, email } object
  const doctorIdOf = (u) => {
    const ref = u.assignedDoctor;
    return (ref && typeof ref === 'object' ? ref._id : ref) || null;
  };

  const doctorsById = Object.fromEntries(doctors.map((d) => [String(d._id), d]));

  // The doctor this patient is under (null if none, or if that doctor account was deleted)
  const doctorFor = (u) => {
    const id = doctorIdOf(u);
    return id ? doctorsById[String(id)] || null : null;
  };

  const wasAssignedToRemovedDoctor = (u) => Boolean(doctorIdOf(u)) && !doctorFor(u);

  const caseloads = doctors.map((d) => ({
    doctor: d,
    patients: patients.filter((p) => String(doctorIdOf(p)) === String(d._id)),
  }));

  const caseloadById = Object.fromEntries(
    caseloads.map((c) => [String(c.doctor._id), c.patients.length])
  );

  const unassignedPatients = patients.filter((p) => !doctorFor(p));
  const assignedCount = patients.length - unassignedPatients.length;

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
              {patients.length}
            </div>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Medical Providers</span>
            <div className={styles.statValue} style={{ color: 'var(--badge-doctor-text)' }}>
              {doctors.length}
            </div>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>System Admins</span>
            <div className={styles.statValue} style={{ color: 'var(--badge-admin-text)' }}>
              {users.filter(u => u.role === 'admin').length}
            </div>
          </div>
          {/* 🆕 Patients with no doctor */}
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Unassigned Patients</span>
            <div className={styles.statValue} style={{ color: unassignedPatients.length > 0 ? 'var(--pending)' : 'var(--ok)' }}>
              {unassignedPatients.length}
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

        {/* 🆕 Doctor–patient assignments */}
        <div className={styles.tableContainer}>
          <div className={styles.sectionHeader}>
            <h3 className={styles.sectionHeading}>🩺 Doctor–Patient Assignments</h3>
            {!loading && (
              <span className={styles.mutedText}>
                {assignedCount} of {plural(patients.length, 'patient')} assigned to a doctor
              </span>
            )}
          </div>

          {loading ? (
            <p className={styles.mutedText}>Loading assignments...</p>
          ) : doctors.length === 0 && patients.length === 0 ? (
            <p className={styles.mutedText}>No doctors or patients registered yet.</p>
          ) : (
            <div className={styles.assignGrid}>
              {caseloads.map(({ doctor, patients: list }) => (
                <div key={doctor._id} className={styles.assignCard}>
                  <div className={styles.assignHead}>
                    <div>
                      <div className={styles.assignName}>{doctor.name}</div>
                      <div className={styles.cellSub}>{doctor.email}</div>
                    </div>
                    <span className={styles.countBadge}>{plural(list.length, 'patient')}</span>
                  </div>

                  {list.length === 0 ? (
                    <p className={styles.emptyNote}>No patients assigned yet.</p>
                  ) : (
                    <ul className={styles.patientList}>
                      {list.map((p) => (
                        <li key={p._id} className={styles.patientItem}>
                          <div className={styles.patientName}>{p.name}</div>
                          <div className={styles.cellSub}>{p.email}</div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}

              {/* Patients without a doctor */}
              {unassignedPatients.length > 0 && (
                <div className={`${styles.assignCard} ${styles.assignCardWarn}`}>
                  <div className={styles.assignHead}>
                    <div>
                      <div className={styles.assignName}>Unassigned patients</div>
                      <div className={styles.cellSub}>No doctor selected</div>
                    </div>
                    <span className={`${styles.countBadge} ${styles.countBadgeWarn}`}>
                      {plural(unassignedPatients.length, 'patient')}
                    </span>
                  </div>
                  <ul className={styles.patientList}>
                    {unassignedPatients.map((p) => (
                      <li key={p._id} className={styles.patientItem}>
                        <div className={styles.patientName}>{p.name}</div>
                        <div className={styles.cellSub}>
                          {p.email}
                          {wasAssignedToRemovedDoctor(p) && ' · previous doctor account was removed'}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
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
                    <th>Assigned To</th>
                    <th>Registered</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map(user => {
                    const assignedDoc = user.role === 'patient' ? doctorFor(user) : null;

                    return (
                      <tr key={user._id}>
                        <td>{user.name}</td>
                        <td>{user.email}</td>
                        <td>
                          <span className={`${styles.badge} ${styles[user.role]}`}>
                            {user.role.toUpperCase()}
                          </span>
                        </td>
                        {/* 🆕 Patients: their doctor. Doctors: their caseload. */}
                        <td>
                          {user.role === 'patient' ? (
                            assignedDoc ? (
                              <div>
                                <span className={styles.docChip}>{assignedDoc.name}</span>
                                <div className={styles.cellSub}>{assignedDoc.email}</div>
                              </div>
                            ) : (
                              <span className={styles.unassignedTag}>
                                {wasAssignedToRemovedDoctor(user) ? 'Doctor removed' : 'Unassigned'}
                              </span>
                            )
                          ) : user.role === 'doctor' ? (
                            <span className={styles.mutedText}>
                              {plural(caseloadById[String(user._id)] || 0, 'patient')}
                            </span>
                          ) : (
                            <span className={styles.mutedText}>—</span>
                          )}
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
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
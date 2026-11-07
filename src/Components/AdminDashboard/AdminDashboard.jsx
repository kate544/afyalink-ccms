import React, { useState, useEffect } from 'react';
import styles from './AdminDashboard.module.css';
import API from '../../utils/api';

export default function AdminDashboard({ userEmail, onSignOut }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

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

  useEffect(() => {
    fetchUsers();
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

  return (
    <div className={styles.pageWrapper}>
      <div className={styles.dashboardContainer}>
        <header className={styles.headerBlock}>
          <div>
            <h1 className={styles.title}>🛡️ AfyaLink Admin Console</h1>
            <p className={styles.subtitle}>System Administration & User Management</p>
          </div>
          <button onClick={onSignOut} className={styles.logoutBtn}>[ Sign Out ]</button>
        </header>

        <div className={styles.userRow}>
          <div>
            <span style={{ color: '#aaa' }}>Logged in as: </span>
            <strong style={{ color: '#fff' }}>{userEmail}</strong>
          </div>
        </div>

        {/* 🆕 Admin Stats Summary */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', marginBottom: '1.5rem' }}>
          <div style={{ background: '#12131a', border: '1px solid #1e202e', padding: '1rem', borderRadius: '8px' }}>
            <span style={{ color: '#777e90', fontSize: '0.8rem', textTransform: 'uppercase' }}>Total Patients</span>
            <div style={{ color: '#64b5f6', fontSize: '2rem', fontWeight: 'bold' }}>
              {users.filter(u => u.role === 'patient').length}
            </div>
          </div>
          <div style={{ background: '#12131a', border: '1px solid #1e202e', padding: '1rem', borderRadius: '8px' }}>
            <span style={{ color: '#777e90', fontSize: '0.8rem', textTransform: 'uppercase' }}>Medical Providers</span>
            <div style={{ color: '#81c784', fontSize: '2rem', fontWeight: 'bold' }}>
              {users.filter(u => u.role === 'doctor').length}
            </div>
          </div>
          <div style={{ background: '#12131a', border: '1px solid #1e202e', padding: '1rem', borderRadius: '8px' }}>
            <span style={{ color: '#777e90', fontSize: '0.8rem', textTransform: 'uppercase' }}>System Admins</span>
            <div style={{ color: '#e57373', fontSize: '2rem', fontWeight: 'bold' }}>
              {users.filter(u => u.role === 'admin').length}
            </div>
          </div>
        </div>

        <div className={styles.tableContainer}>
          <h3 className={styles.sectionHeading}>System Users ({users.length})</h3>
          
          {loading ? (
            <p>Loading users...</p>
          ) : (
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
          )}
        </div>
      </div>
    </div>
  );
}
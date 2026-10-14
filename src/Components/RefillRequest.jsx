// src/components/RefillRequest.jsx
import React, { useState } from 'react';
import API from '../utils/api';

export default function RefillRequest() {
  const [refill, setRefill] = useState({ medication: '', dosage: '', quantity: 1, notes: '' });

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await API.post('/refills', refill);
      alert('Refill requested!');
      console.log('Created:', res.data);
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to request refill');
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <input
        type="text"
        placeholder="Medication Name"
        value={refill.medication}
        onChange={(e) => setRefill({ ...refill, medication: e.target.value })}
        required
      />
      <input
        type="text"
        placeholder="Dosage (e.g. 500mg)"
        value={refill.dosage}
        onChange={(e) => setRefill({ ...refill, dosage: e.target.value })}
        required
      />
      <button type="submit">Request Refill</button>
    </form>
  );
}
// src/components/VitalLogger.jsx
import React, { useState } from 'react';
import API from '../utils/api';

export default function VitalLogger() {
  const [vitals, setVitals] = useState({
    metricType: 'blood_pressure',
    systolic: '',
    diastolic: '',
    unit: 'mmHg',
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await API.post('/telemetry', vitals);
      alert('Vitals logged successfully!');
      console.log('Logged:', res.data);
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to submit vitals');
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <input
        type="number"
        placeholder="Systolic (e.g. 120)"
        value={vitals.systolic}
        onChange={(e) => setVitals({ ...vitals, systolic: Number(e.target.value) })}
        required
      />
      <input
        type="number"
        placeholder="Diastolic (e.g. 80)"
        value={vitals.diastolic}
        onChange={(e) => setVitals({ ...vitals, diastolic: Number(e.target.value) })}
        required
      />
      <button type="submit">Log Vitals</button>
    </form>
  );
}
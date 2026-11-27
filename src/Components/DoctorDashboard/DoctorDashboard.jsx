import React, { useState, useEffect } from 'react';
import styles from './DoctorDashboard.module.css';
import API from '../../utils/api';
import { getMetricConfig, buildSeries, isAbnormal } from '../../utils/vitalsMetrics';
import TextSizeControl from '../TextSizeControl/TextSizeControl';
import ThemeToggle from '../ThemeToggle/ThemeToggle';

// Shared inline-style helpers. They use CSS variables so they follow the light/dark theme.
const overlayStyle = {
  position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
  background: 'var(--overlay)',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  zIndex: 1000,
};

const modalCardStyle = (borderColor, width, extra = {}) => ({
  background: 'var(--modal-bg)',
  border: `1px solid ${borderColor}`,
  color: 'var(--text-main)',
  padding: '1.5rem',
  borderRadius: '8px',
  width,
  maxWidth: '90%',
  ...extra,
});

const fieldLabelStyle = { display: 'block', color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: '0.4rem' };

const fieldStyle = {
  width: '100%',
  background: 'var(--field-bg)',
  border: '1px solid var(--field-border)',
  color: 'var(--text-main)',
  padding: '0.6rem',
  borderRadius: '4px',
};

const primaryBtnStyle = {
  background: '#1565c0', color: '#fff', border: 'none',
  padding: '0.6rem 1.2rem', borderRadius: '4px', fontWeight: 'bold', cursor: 'pointer',
};

const cancelBtnStyle = {
  background: 'transparent', color: 'var(--cancel-text)',
  border: '1px solid var(--cancel-border)', padding: '0.6rem 1.2rem', borderRadius: '4px', cursor: 'pointer',
};

// Daily dose tracking helpers
const doseStatusStyle = (status) => {
  if (status === 'Taken') return { color: 'var(--ok)', icon: '✓', label: 'Taken' };
  if (status === 'Missed') return { color: 'var(--danger-text)', icon: '⚠️', label: 'Missed' };
  return { color: 'var(--pending)', icon: '⏳', label: 'Pending' };
};

const formatDoseTime = (iso) =>
  new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export default function DoctorDashboard({ userEmail, onSignOut }) {
  const [isHighContrast, setIsHighContrast] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [carePlanInput, setCarePlanInput] = useState('');
  const [activeCallRoom, setActiveCallRoom] = useState(null);

  const [incomingPatients, setIncomingPatients] = useState([]);
  const [telemetryRecords, setTelemetryRecords] = useState([]);
  const [historyPatient, setHistoryPatient] = useState(null);

  const [savedCarePlans, setSavedCarePlans] = useState({});
  
  // 🆕 Payment Status State
  const [paymentStatuses, setPaymentStatuses] = useState({});

  useEffect(() => {
    const pollTelemetry = async () => {
      try {
        const res = await API.get('/telemetry');
        const records = res.data;
        setTelemetryRecords(records);

        const latestByPatient = new Map();
        for (const rec of records) {
          const pid = rec.patient?._id || rec.patient;
          if (pid && !latestByPatient.has(pid)) {
            latestByPatient.set(pid, rec);
          }
        }

        setIncomingPatients((prev) =>
          Array.from(latestByPatient.values()).map((rec) => {
            const pid = rec.patient?._id || rec.patient;
            const isSpike =
              (rec.systolic && Number(rec.systolic) > 140) ||
              (rec.diastolic && Number(rec.diastolic) > 90) ||
              (rec.bloodGlucose && Number(rec.bloodGlucose) > 10.0) ||
              (rec.spO2 && Number(rec.spO2) < 92) ||
              rec.hasSos === true;

            return {
              id: pid,
              name: rec.patient?.name || 'Unknown Patient',
              condition: rec.condition || 'Unspecified',
              lastSys: rec.systolic ?? null,
              lastDia: rec.diastolic ?? null,
              peakFlow: rec.peakFlow ?? null,
              spO2: rec.spO2 ?? null,
              bloodGlucose: rec.bloodGlucose ?? null,
              mealContext: rec.mealContext || null,
              status: isSpike ? 'Spike' : 'Normal',
              time: new Date(rec.recordedAt || rec.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              hasSos: isSpike || !!rec.hasSos,
              medTaken: rec.medicationTaken ?? true,
              notes: rec.symptomNotes || 'Vitals submitted',
            };
          })
        );
      } catch (err) {
        console.error('Telemetry fetch error:', err);
      }
    };

    pollTelemetry();
    const interval = setInterval(pollTelemetry, 2000);
    return () => clearInterval(interval);
  }, []);

  // 🆕 Fetch Payment Statuses whenever incomingPatients updates
  useEffect(() => {
    const fetchPaymentStatuses = async () => {
      const statuses = {};
      for (const patient of incomingPatients) {
        try {
          const res = await API.get(`/payments/patient/${patient.id}`);
          // 🔍 Debugging log to see what the backend actually returns
          console.log(`Payment status for ${patient.name}:`, res.data);
          statuses[patient.id] = res.data;
        } catch (err) {
          console.error(`Failed to fetch payment for ${patient.name}`, err);
          statuses[patient.id] = { hasPaid: false, planType: null };
        }
      }
      setPaymentStatuses(statuses);
    };

    if (incomingPatients.length > 0) {
      fetchPaymentStatuses();
    }
  }, [incomingPatients]);

  const [refillRequests, setRefillRequests] = useState([]);

  useEffect(() => {
    const pollRefills = async () => {
      try {
        const res = await API.get('/refills', { params: { status: 'Pending' } });
        setRefillRequests(
          res.data.map((r) => ({
            id: r._id,
            patient: r.patient?.name || 'Unknown Patient',
            medication: r.medication,
            dosage: r.dosage,
            requestedOn: new Date(r.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }),
          }))
        );
      } catch (err) {
        console.error('Refill fetch error:', err);
      }
    };

    pollRefills();
    const interval = setInterval(pollRefills, 2000);
    return () => clearInterval(interval);
  }, []);

  const [allDosesToday, setAllDosesToday] = useState([]);
  const [doseError, setDoseError] = useState('');

  useEffect(() => {
    const pollDoses = async () => {
      try {
        const res = await API.get('/adherence');
        const rawData = Array.isArray(res.data) ? res.data : [];
        const validDoses = rawData.filter(log => log?._id && log.scheduledFor);
        setAllDosesToday(validDoses);
        setDoseError('');
      } catch (err) {
        console.error('Dose tracking fetch error:', err);
        setDoseError(
          err?.response
            ? `Could not load doses (server replied ${err.response.status}).`
            : 'Could not reach the server to load taken doses.'
        );
      }
    };

    pollDoses();
    const interval = setInterval(pollDoses, 5000);
    return () => clearInterval(interval);
  }, []);

  const takenDoses = allDosesToday.filter(log => log.status === 'Taken');
  const missedDoses = allDosesToday.filter(log => log.status === 'Missed');
  const pendingDoses = allDosesToday.filter(log => log.status === 'Pending' || !log.status);

  const totalTakenToday = takenDoses.length;
  const totalMissedToday = missedDoses.length;
  const totalPendingToday = pendingDoses.length;

  const doseGroups = (() => {
    const byPatient = new Map();
    allDosesToday.forEach((log) => {
      const pid = log.patient?._id || log.patient || 'unknown';
      if (!byPatient.has(pid)) {
        byPatient.set(pid, { id: pid, name: log.patient?.name || 'Unknown Patient', logs: [] });
      }
      byPatient.get(pid).logs.push(log);
    });

    return Array.from(byPatient.values())
      .map((group) => {
        group.logs.sort((a, b) => new Date(a.scheduledFor) - new Date(b.scheduledFor));
        const taken = group.logs.filter((l) => l.status === 'Taken').length;
        const missed = group.logs.filter((l) => l.status === 'Missed').length;
        const pending = group.logs.filter((l) => l.status === 'Pending' || !l.status).length;
        const due = taken + missed;
        return { ...group, taken, missed, pending, adherence: due > 0 ? Math.round((taken / due) * 100) : null };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  })();

  const [sosAlerts, setSosAlerts] = useState([]);

  useEffect(() => {
    const pollSosAlerts = async () => {
      try {
        const res = await API.get('/alerts', { params: { status: 'Active' } });
        setSosAlerts(
          res.data.map((a) => ({
            id: a._id,
            patientId: a.patient?._id,
            patientName: a.patient?.name || 'Unknown Patient',
            smsDispatched: a.smsDispatched,
            triggeredAt: new Date(a.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          }))
        );
      } catch (err) {
        console.error('SOS alert fetch error:', err);
      }
    };

    pollSosAlerts();
    const interval = setInterval(pollSosAlerts, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleAcknowledgeAlert = async (alertId, patientName) => {
    try {
      await API.post(`/alerts/${alertId}/acknowledge`);
      setSosAlerts((prev) => prev.filter((a) => a.id !== alertId));
      alert(`✅ SOS Acknowledged for ${patientName}. Clinical response has been logged.`);
    } catch (err) {
      console.error('Acknowledge alert error:', err);
      alert('❌ Could not acknowledge alert — check backend connection.');
    }
  };

  useEffect(() => {
    const pollCarePlans = async () => {
      try {
        const res = await API.get('/careplans');
        const byPatient = {};
        res.data.forEach((cp) => {
          byPatient[cp.patient] = { content: cp.content, updatedAt: cp.updatedAt };
        });
        setSavedCarePlans(byPatient);
      } catch (err) {
        console.error('Care plan fetch error:', err);
      }
    };

    pollCarePlans();
    const interval = setInterval(pollCarePlans, 15000);
    return () => clearInterval(interval);
  }, []);

  const [appointments] = useState([
    { id: 'APT-301', patient: 'Kathryn Mwamburi', slot: 'Today at 2:00 PM (EAT)', status: 'Confirmed' },
    { id: 'APT-302', patient: 'David Omwamba', slot: 'Tomorrow at 10:00 AM (EAT)', status: 'Pending' }
  ]);

  const handleApproveRefill = async (id, medName, patientName) => {
    try {
      await API.post(`/refills/${id}/resolve`, { action: 'approve' });
      setRefillRequests((prev) => prev.filter((req) => req.id !== id));
      alert(`✅ Refill Approved: ${medName} for ${patientName} authorized.`);
    } catch (err) {
      console.error('Refill approve error:', err);
      alert('❌ Could not approve refill — check backend connection.');
    }
  };

  const handleDeclineRefill = async (id, medName, patientName) => {
    try {
      await API.post(`/refills/${id}/resolve`, { action: 'decline' });
      setRefillRequests((prev) => prev.filter((req) => req.id !== id));
      alert(`❌ Refill Declined: Request for ${medName} (${patientName}) rejected.`);
    } catch (err) {
      console.error('Refill decline error:', err);
      alert('❌ Could not decline refill — check backend connection.');
    }
  };

  const handleReviewRecord = (patient) => {
    setSelectedPatient(patient);
    setCarePlanInput(savedCarePlans[patient.id]?.content || '');
  };

  const handleSaveCarePlan = async (e) => {
    e.preventDefault();
    if (!selectedPatient) return;

    try {
      const res = await API.post('/careplans', {
        patientId: selectedPatient.id,
        content: carePlanInput,
      });

      setSavedCarePlans((prev) => ({
        ...prev,
        [selectedPatient.id]: {
          content: res.data?.record?.content ?? carePlanInput,
          updatedAt: res.data?.record?.updatedAt ?? new Date().toISOString(),
        },
      }));
      alert(`📝 Care Plan saved for ${selectedPatient.name}. They will see it on their dashboard.`);
      setSelectedPatient(null);
    } catch (err) {
      console.error('Save care plan error:', err);
      if (err.response) {
        const serverMsg = err.response.data?.error || err.response.data?.message;
        alert(`❌ Could not save care plan (server replied ${err.response.status}${serverMsg ? `: ${serverMsg}` : ''}).`);
      } else {
        alert('❌ Could not reach the server. Check that the backend is running (and was restarted after adding the care plan routes).');
      }
    }
  };

  const [showPrescribeModal, setShowPrescribeModal] = useState(false);
  const [prescribeTarget, setPrescribeTarget] = useState(null);
  const [prescribeName, setPrescribeName] = useState('');
  const [prescribeDosage, setPrescribeDosage] = useState('');
  const [prescribeFrequency, setPrescribeFrequency] = useState('');
  const [prescribeTimes, setPrescribeTimes] = useState('');

  const handleOpenPrescribe = (patient) => {
    setPrescribeTarget({ id: patient.id, name: patient.name });
    setPrescribeName('');
    setPrescribeDosage('');
    setPrescribeFrequency('');
    setPrescribeTimes('');
    setShowPrescribeModal(true);
  };

  const handlePrescribeSubmit = async (e) => {
    e.preventDefault();
    if (!prescribeTarget) return;

    const timesArray = prescribeTimes
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    if (timesArray.length === 0) {
      alert('⚠️ Enter at least one dose time, e.g. 08:00, 20:00');
      return;
    }

    try {
      await API.post('/prescriptions', {
        patientId: prescribeTarget.id,
        name: prescribeName,
        dosage: prescribeDosage,
        frequency: prescribeFrequency,
        times: timesArray,
      });

      alert(` Prescription saved for ${prescribeTarget.name}: ${prescribeName} (${prescribeDosage}).\nThe reminder cron will start scheduling doses within 15 minutes.`);
      setShowPrescribeModal(false);
    } catch (err) {
      console.error('Create prescription error:', err);
      const serverMsg = err.response?.data?.error;
      alert(serverMsg ? `❌ ${serverMsg}` : '❌ Could not save prescription — check backend connection.');
    }
  };

  const historyRecords = historyPatient
    ? telemetryRecords.filter((r) => (r.patient?._id || r.patient) === historyPatient.id)
    : [];
  const historyCfg = getMetricConfig(historyPatient?.condition || '');
  const historySeries = buildSeries(historyRecords, historyCfg, 10);
  const historyValues = historyRecords
    .map((r) => r[historyCfg.key])
    .filter((v) => v !== null && v !== undefined && v !== '')
    .map(Number);
  const historyAvg = historyValues.length
    ? (historyValues.reduce((a, b) => a + b, 0) / historyValues.length).toFixed(1)
    : '--';
  const historyExtreme = historyValues.length
    ? (historyCfg.direction === 'below' ? Math.min(...historyValues) : Math.max(...historyValues))
    : '--';
  const historyAbnormal = historyValues.filter((v) => isAbnormal(v, historyCfg)).length;

  const formatReading = (r) => {
    const parts = [];
    if (r.systolic != null) parts.push(`BP ${r.systolic}/${r.diastolic ?? '--'} mmHg`);
    if (r.peakFlow != null) parts.push(`Peak flow ${r.peakFlow} L/min`);
    if (r.spO2 != null) parts.push(`SpO2 ${r.spO2}%`);
    if (r.bloodGlucose != null) {
      parts.push(`Glucose ${r.bloodGlucose} mmol/L${r.mealContext ? ` (${r.mealContext})` : ''}`);
    }
    return parts.join(' · ') || '—';
  };

  return (
    <div className={`${styles.pageWrapper} ${isHighContrast ? styles.highContrastTheme : ''}`}>
      <div className={styles.dashboardContainer}>

        <header className={styles.headerBlock} style={{ flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 className={styles.title}>🩺 AfyaLink CCMS</h1>
            <p className={styles.subtitle}>Connected Active Provider Control Node</p>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <ThemeToggle />
            <div className={styles.controlsGroup}>
              <TextSizeControl />
            </div>
            <button
              className={styles.contrastBadge}
              onClick={() => setIsHighContrast(!isHighContrast)}
            >
              {isHighContrast ? 'HIGH CONTRAST: ON' : 'STANDARD CONTRAST'}
            </button>
          </div>
        </header>

        <div className={styles.userRow}>
          <div className={styles.profileMeta}>
            <div className={styles.avatar}>DR</div>
            <div>
              <div className={styles.profileName}>Clinical Supervisor Station</div>
              <div className={styles.profileId}>Session Context: {userEmail || 'doctor@afyalink.co.ke'}</div>
            </div>
          </div>
          <button className={styles.logoutBtn} onClick={onSignOut}>
            [ Clear Session & Exit ]
          </button>
        </div>

        <div className={styles.statsStrip}>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Active Tracked Nodes</span>
            <div className={styles.statValue}>{incomingPatients.length} <span className={styles.statUnit}>Patients</span></div>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Critical Alarms Pending</span>
            <div className={styles.statValue} style={{ color: 'var(--warn-text)' }}>
              {incomingPatients.filter(p => p.status === 'Spike').length} <span className={styles.statUnit}>Spikes</span>
            </div>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>🚨 Active SOS Alerts</span>
            <div className={styles.statValue} style={{ color: 'var(--sos-title)' }}>
              {sosAlerts.length} <span className={styles.statUnit}>Urgent</span>
            </div>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Pending Refills</span>
            <div className={styles.statValue} style={{ color: 'var(--accent-cyan)' }}>
              {refillRequests.length} <span className={styles.statUnit}>Requests</span>
            </div>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>💊 Missed Doses</span>
            <div className={styles.statValue} style={{ color: 'var(--danger-text)' }}>
              {totalMissedToday} <span className={styles.statUnit}>Today</span>
            </div>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>✅ Doses Taken</span>
            <div className={styles.statValue} style={{ color: 'var(--ok)' }}>
              {totalTakenToday} <span className={styles.statUnit}>Today</span>
            </div>
          </div>
        </div>

        {sosAlerts.length > 0 && (
          <div className={styles.sosBanner} role="alert">
            <h3 className={styles.sosTitle}>🚨 URGENT EMERGENCY DISPATCH ALERTS</h3>
            {sosAlerts.map(alertItem => (
              <div key={alertItem.id} className={styles.sosRow}>
                <div style={{ fontSize: '0.85rem' }}>
                  <strong style={{ color: 'var(--text-main)' }}>{alertItem.patientName}</strong>{' '}
                  <span className={styles.sosText}>🚨 SOS Flagged at {alertItem.triggeredAt}</span>
                  {!alertItem.smsDispatched && (
                    <span style={{ color: 'var(--pending)', marginLeft: '0.5rem', fontSize: '0.75rem' }}>(SMS not delivered)</span>
                  )}
                </div>
                <button
                  className={styles.ackBtn}
                  onClick={() => handleAcknowledgeAlert(alertItem.id, alertItem.patientName)}
                >
                  Acknowledge
                </button>
              </div>
            ))}
          </div>
        )}

        <div className={styles.streamSection}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h3 className={styles.sectionHeading} style={{ margin: 0 }}>Remote Telemetry Monitor Stream</h3>
            <span className={styles.liveBadge}>🔴 LIVE STREAM ACTIVE</span>
          </div>

          {incomingPatients.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No patient telemetry yet — waiting for the first vitals log.</p>
          ) : (
            <div className={styles.patientGrid}>
              {incomingPatients.map((patient) => {
                // Determine payment badge text/color
                const payInfo = paymentStatuses[patient.id];
                let badgeText = '❌ UNPAID';
                let badgeBg = 'var(--danger-text)';

                if (payInfo && payInfo.hasPaid) {
                  if (payInfo.planType === 'monthly') {
                    badgeText = '⭐ PREMIUM';
                    badgeBg = '#6a1b9a'; // Purple for premium
                  } else {
                    badgeText = '✓ PAID SINGLE';
                    badgeBg = 'var(--ok)'; // Green for single
                  }
                }

                return (
                  <div key={patient.id} className={styles.patientCard} style={{ borderColor: patient.hasSos ? 'var(--sos-border)' : undefined }}>
                    <div className={styles.cardHeader}>
                      <div>
                        <h4 className={styles.patientName}>{patient.name}</h4>
                        <span className={styles.patientId}>ID: {patient.id} | {patient.condition}</span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                        <span className={patient.status === 'Spike' ? styles.badgeSpike : styles.badgeNormal}>
                          ● {patient.status}
                        </span>
                        {/* 🆕 PAYMENT BADGE */}
                        <span style={{ 
                          fontSize: '0.7rem', fontWeight: 'bold', padding: '2px 6px', 
                          borderRadius: '4px', background: badgeBg, color: '#fff',
                          letterSpacing: '0.5px'
                        }}>
                          {badgeText}
                        </span>
                      </div>
                    </div>

                    <div className={styles.vitalsRow}>
                      {(patient.condition === 'Asthma' || patient.condition === 'COPD') ? (
                        <>
                          <div className={styles.vitalData}>
                            <span className={styles.vitalLabel}>Peak Flow</span>
                            <div className={styles.vitalValue}>{patient.peakFlow || '--'}<span className={styles.unitText}>L/min</span></div>
                          </div>
                          <div className={styles.vitalData}>
                            <span className={styles.vitalLabel}>SpO2 Saturation</span>
                            <div className={styles.vitalValue}>{patient.spO2 || '--'}<span className={styles.unitText}>%</span></div>
                          </div>
                        </>
                      ) : patient.condition?.includes('Diabetes') ? (
                        <>
                          <div className={styles.vitalData}>
                            <span className={styles.vitalLabel}>Blood Glucose</span>
                            <div className={styles.vitalValue}>{patient.bloodGlucose || '--'}<span className={styles.unitText}>mmol/L</span></div>
                          </div>
                          <div className={styles.vitalData}>
                            <span className={styles.vitalLabel}>Meal Context</span>
                            <div className={styles.vitalValue} style={{ fontSize: '0.85rem', marginTop: '0.3rem' }}>{patient.mealContext || 'Fasting'}</div>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className={styles.vitalData}>
                            <span className={styles.vitalLabel}>Systolic</span>
                            <div className={styles.vitalValue}>{patient.lastSys || '--'}<span className={styles.unitText}>mmHg</span></div>
                          </div>
                          <div className={styles.vitalData}>
                            <span className={styles.vitalLabel}>Diastolic</span>
                            <div className={styles.vitalValue}>{patient.lastDia || '--'}<span className={styles.unitText}>mmHg</span></div>
                          </div>
                        </>
                      )}
                    </div>

                    <div style={{ marginTop: '0.6rem', paddingTop: '0.6rem', borderTop: '1px solid var(--inner-border)', fontSize: '0.78rem' }}>
                      <div style={{ color: patient.medTaken ? 'var(--ok)' : 'var(--pending)', fontWeight: 'bold' }}>
                         Daily Dose: {patient.medTaken ? '✓ Recorded Taken' : '⚠️ Unconfirmed / Missed'}
                      </div>
                      {patient.notes && (
                        <div style={{ color: 'var(--text-muted)', fontStyle: 'italic', marginTop: '0.2rem', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                          📝 "{patient.notes}"
                        </div>
                      )}
                    </div>

                    <div className={styles.cardFooter} style={{ gap: '0.5rem' }}>
                      <span className={styles.timeTag}>🕒 {patient.time}</span>
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <button className={styles.historyBtn} onClick={() => setHistoryPatient(patient)}>
                           History
                        </button>
                        <button className={styles.prescribeBtn} onClick={() => handleOpenPrescribe(patient)}>
                           Prescribe
                        </button>
                        <button className={styles.actionBtn} onClick={() => handleReviewRecord(patient)}>
                          [ Review & Care Plan ]
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className={styles.panelGrid}>
          <div className={styles.panelBox}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem', gap: '0.5rem' }}>
              <h3 className={styles.sectionHeading} style={{ color: 'var(--accent-cyan)', margin: 0 }}>Prescription Refill Requests</h3>
              <span className={styles.liveBadge}>🔴 LIVE</span>
            </div>
            {refillRequests.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No pending refill requests.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                {refillRequests.map(req => (
                  <div key={req.id} className={styles.innerBox} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ color: 'var(--text-main)', fontWeight: 'bold', fontSize: '0.85rem' }}>{req.medication} ({req.dosage})</div>
                      <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Patient: {req.patient} • {req.requestedOn}</div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                      <button className={styles.approveBtn} onClick={() => handleApproveRefill(req.id, req.medication, req.patient)}>Approve</button>
                      <button className={styles.declineBtn} onClick={() => handleDeclineRefill(req.id, req.medication, req.patient)}>Decline</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className={styles.panelBox}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem', gap: '0.5rem' }}>
              <h3 className={styles.sectionHeading} style={{ color: 'var(--danger-text)', margin: 0 }}>⚠️ Missed Doses Today</h3>
              <span className={`${styles.liveBadge} ${styles.liveBadgeRed}`}>🔴 LIVE</span>
            </div>
            {missedDoses.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No missed doses recorded today.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                {missedDoses.map(dose => (
                  <div key={dose._id} className={styles.innerBox} style={{ borderColor: 'var(--missed-border)' }}>
                    <div style={{ color: 'var(--text-main)', fontWeight: 'bold', fontSize: '0.85rem' }}>
                      {dose.prescription ? `${dose.prescription.name} (${dose.prescription.dosage})` : 'Unknown medication'}
                    </div>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Patient: {dose.patient?.name || 'Unknown'}</div>
                    <div style={{ color: 'var(--danger-text)', fontSize: '0.75rem', marginTop: '0.2rem' }}>
                      Scheduled: {new Date(dose.scheduledFor).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className={styles.panelBox} style={{ marginTop: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem', gap: '0.5rem', flexWrap: 'wrap' }}>
            <h3 className={styles.sectionHeading} style={{ color: 'var(--ok)', margin: 0 }}>✅ Daily Dose Tracking</h3>
            <span className={styles.liveBadge}>🔴 LIVE</span>
          </div>

          {doseError ? (
            <p style={{ color: 'var(--danger-text)', fontSize: '0.85rem', margin: 0 }}>{doseError}</p>
          ) : (
            <>
              <div style={{ display: 'flex', gap: '0.8rem', marginBottom: '0.9rem', flexWrap: 'wrap' }}>
                {[
                  { label: 'Taken', value: totalTakenToday, color: 'var(--ok)' },
                  { label: 'Missed', value: totalMissedToday, color: 'var(--danger-text)' },
                  { label: 'Pending', value: totalPendingToday, color: 'var(--pending)' },
                ].map((s) => (
                  <div key={s.label} className={styles.innerBox} style={{ flex: '1 1 110px' }}>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem', textTransform: 'uppercase' }}>{s.label} today</div>
                    <div style={{ color: s.color, fontSize: '1.2rem', fontWeight: 'bold' }}>{s.value}</div>
                  </div>
                ))}
              </div>

              {doseGroups.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: 0 }}>No doses scheduled for today yet.</p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '0.9rem' }}>
                  {doseGroups.map((group) => (
                    <div key={group.id} className={styles.innerBox}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.6rem' }}>
                        <div style={{ color: 'var(--text-main)', fontWeight: 'bold', fontSize: '0.9rem' }}>{group.name}</div>
                        <span style={{ color: group.adherence === null ? 'var(--text-muted)' : group.adherence >= 80 ? 'var(--ok)' : group.adherence >= 50 ? 'var(--pending)' : 'var(--danger-text)', fontWeight: 'bold', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                          {group.adherence === null ? 'No doses due yet' : `${group.adherence}% adherence`}
                        </span>
                      </div>
                      <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem', marginBottom: '0.6rem' }}>
                        {group.taken} taken · {group.missed} missed · {group.pending} pending
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', maxHeight: '240px', overflowY: 'auto' }}>
                        {group.logs.map((log) => {
                          const st = doseStatusStyle(log.status);
                          const medLabel = log.prescription ? `${log.prescription.name} (${log.prescription.dosage})` : 'Unknown medication';
                          return (
                            <div key={log._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', background: 'var(--row-bg)', borderRadius: '4px', padding: '0.4rem 0.6rem' }}>
                              <div>
                                <div style={{ color: 'var(--text-main)', fontWeight: 'bold', fontSize: '0.8rem' }}>{medLabel}</div>
                                <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>
                                  Scheduled {formatDoseTime(log.scheduledFor)}
                                  {log.status === 'Taken' && log.takenAt ? ` · Recorded taken ${formatDoseTime(log.takenAt)}` : ''}
                                </div>
                              </div>
                              <span style={{ color: st.color, fontWeight: 'bold', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                                {st.icon} {st.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <div className={styles.panelBox} style={{ marginTop: '1.5rem' }}>
          <h3 className={styles.sectionHeading} style={{ color: 'var(--ok)', marginBottom: '0.8rem' }}>📅 Scheduled Telehealth Sessions</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            {appointments.map(apt => (
              <div key={apt.id} className={styles.innerBox} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                <div>
                  <div style={{ color: 'var(--text-main)', fontWeight: 'bold', fontSize: '0.85rem' }}>{apt.patient}</div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Slot: {apt.slot}</div>
                </div>
                <button
                  className={styles.joinBtn}
                  onClick={() => {
                    const room = `AfyaLink-Consultation-${apt.patient.replace(/\s+/g, '')}`;
                    setActiveCallRoom(room);
                  }}
                >
                  Join Call
                </button>
              </div>
            ))}
          </div>
        </div>

        {selectedPatient && (
          <div role="dialog" aria-modal="true" aria-label="Care plan" style={overlayStyle}>
            <div style={modalCardStyle('var(--brand-link)', '480px')}>
              <h3 style={{ color: 'var(--brand-link)', marginTop: 0, fontSize: '1.1rem' }}>📋 Care Plan: {selectedPatient.name}</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginBottom: '1rem' }}>ID: {selectedPatient.id} | Condition: {selectedPatient.condition}</p>

              <form onSubmit={handleSaveCarePlan}>
                <div style={{ marginBottom: '1rem' }}>
                  <label style={fieldLabelStyle}>Physician Directives & Instructions</label>
                  <textarea
                    rows="4"
                    placeholder="e.g. Maintain a low-sodium diet and record readings each morning. Contact the clinic if systolic exceeds 140 for two days."
                    value={carePlanInput}
                    onChange={(e) => setCarePlanInput(e.target.value)}
                    style={{ ...fieldStyle, fontSize: '0.85rem', resize: 'vertical' }}
                    required
                  />
                </div>

                <div style={{ display: 'flex', gap: '0.8rem', justifyContent: 'flex-end' }}>
                  <button type="submit" style={primaryBtnStyle}>
                    Save Directive
                  </button>
                  <button type="button" onClick={() => setSelectedPatient(null)} style={cancelBtnStyle}>
                    Close
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {historyPatient && (
          <div role="dialog" aria-modal="true" aria-label="Reading history" style={overlayStyle}>
            <div style={modalCardStyle('#6a1b9a', '680px', { maxWidth: '92%', maxHeight: '90vh', overflowY: 'auto' })}>
              <h3 style={{ color: 'var(--history-accent)', marginTop: 0, marginBottom: '0.2rem' }}>Reading History — {historyPatient.name}</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginTop: 0 }}>
                {historyPatient.condition} · plotting {historyCfg.label} ({historyCfg.unit})
              </p>

              {historyValues.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No {historyCfg.label} readings recorded for this patient yet.</p>
              ) : (
                <>
                  <div style={{ display: 'flex', gap: '0.8rem', marginBottom: '0.8rem', flexWrap: 'wrap' }}>
                    {[
                      { label: 'Readings', value: historyValues.length },
                      { label: 'Average', value: historyAvg },
                      { label: historyCfg.direction === 'below' ? 'Lowest' : 'Peak', value: historyExtreme },
                      { label: 'Abnormal readings', value: historyAbnormal },
                    ].map((stat) => (
                      <div key={stat.label} style={{ flex: '1 1 110px', background: 'var(--inner-bg)', border: '1px solid var(--inner-border)', borderRadius: '6px', padding: '0.6rem' }}>
                        <div style={{ color: 'var(--text-muted)', fontSize: '0.7rem', textTransform: 'uppercase' }}>{stat.label}</div>
                        <div style={{ color: 'var(--text-main)', fontSize: '1.2rem', fontWeight: 'bold' }}>{stat.value}</div>
                      </div>
                    ))}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-around', height: '170px', borderLeft: '2px solid var(--axis)', borderBottom: '2px solid var(--axis)', padding: '0 0.5rem', marginTop: '0.5rem' }}>
                    {historySeries.map((item) => (
                      <div key={item.id} title={item.full} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%', flex: 1 }}>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-main)', fontWeight: 'bold', marginBottom: '0.25rem' }}>{item.value}</span>
                        <div style={{ width: '24px', height: `${Math.min(92, (item.value / historyCfg.scaleMax) * 100)}%`, background: item.abnormal ? '#ffb300' : 'var(--bar)', borderRadius: '3px 3px 0 0' }} />
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-around', padding: '0.3rem 0.5rem 0', marginBottom: '0.8rem' }}>
                    {historySeries.map((item) => (
                      <div key={item.id} style={{ flex: 1, textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.65rem', lineHeight: 1.3 }}>
                        {item.label}<br />{item.time}
                      </div>
                    ))}
                  </div>
                  <div style={{ background: 'var(--danger-bg)', border: '1px dashed var(--danger-border)', borderRadius: '6px', color: 'var(--danger-text)', fontWeight: 'bold', fontSize: '0.8rem', padding: '0.6rem', marginBottom: '1rem' }}>
                    🎯 {historyCfg.thresholdText}
                  </div>
                </>
              )}

              <h4 style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', margin: '0 0 0.5rem 0' }}>All recorded readings (newest first)</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', maxHeight: '220px', overflowY: 'auto' }}>
                {historyRecords.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>No readings yet.</p>
                ) : (
                  historyRecords.slice(0, 25).map((r) => (
                    <div key={r._id} style={{ background: 'var(--inner-bg)', border: '1px solid var(--inner-border)', borderRadius: '6px', padding: '0.5rem 0.7rem', fontSize: '0.78rem' }}>
                      <div style={{ color: 'var(--text-main)', fontWeight: 'bold' }}>{formatReading(r)}</div>
                      <div style={{ color: 'var(--text-muted)' }}>
                        {new Date(r.recordedAt || r.createdAt).toLocaleString()}
                        {' · '}Dose: {r.medicationTaken === false ? 'Missed' : 'Taken'}
                        {r.symptomNotes ? ` · "${r.symptomNotes}"` : ''}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div style={{ textAlign: 'right', marginTop: '1rem' }}>
                <button onClick={() => setHistoryPatient(null)} style={{ ...cancelBtnStyle, padding: '0.5rem 1rem' }}>
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {showPrescribeModal && prescribeTarget && (
          <div role="dialog" aria-modal="true" aria-label="Prescribe medication" style={overlayStyle}>
            <div style={modalCardStyle('var(--ok)', '440px')}>
              <h3 style={{ color: 'var(--ok)', marginTop: 0 }}> Prescribe Medication</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginBottom: '1rem' }}>
                For: <strong style={{ color: 'var(--text-main)' }}>{prescribeTarget.name}</strong>
              </p>

              <form onSubmit={handlePrescribeSubmit}>
                <div style={{ marginBottom: '1rem' }}>
                  <label style={fieldLabelStyle}>Medication Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Amlodipine"
                    value={prescribeName}
                    onChange={(e) => setPrescribeName(e.target.value)}
                    required
                    style={fieldStyle}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem', marginBottom: '1rem' }}>
                  <div>
                    <label style={fieldLabelStyle}>Dosage</label>
                    <input
                      type="text"
                      placeholder="e.g. 5mg"
                      value={prescribeDosage}
                      onChange={(e) => setPrescribeDosage(e.target.value)}
                      required
                      style={fieldStyle}
                    />
                  </div>
                  <div>
                    <label style={fieldLabelStyle}>Frequency (display label)</label>
                    <input
                      type="text"
                      placeholder="e.g. Once Daily (Morning)"
                      value={prescribeFrequency}
                      onChange={(e) => setPrescribeFrequency(e.target.value)}
                      required
                      style={fieldStyle}
                    />
                  </div>
                </div>

                <div style={{ marginBottom: '1.2rem' }}>
                  <label style={fieldLabelStyle}>Dose Times (24hr, comma-separated)</label>
                  <input
                    type="text"
                    placeholder="e.g. 08:00, 20:00"
                    value={prescribeTimes}
                    onChange={(e) => setPrescribeTimes(e.target.value)}
                    required
                    style={fieldStyle}
                  />
                  <p style={{ color: 'var(--text-subtle)', fontSize: '0.72rem', marginTop: '0.4rem', marginBottom: 0 }}>
                    The reminder system checks every 15 minutes and sends an SMS to the patient at each time listed.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '0.8rem', justifyContent: 'flex-end' }}>
                  <button type="submit" style={{ ...primaryBtnStyle, background: '#2e7d32' }}>
                    Save Prescription
                  </button>
                  <button type="button" onClick={() => setShowPrescribeModal(false)} style={cancelBtnStyle}>
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {activeCallRoom && (
          <div role="dialog" aria-modal="true" aria-label="Telehealth session" style={{ ...overlayStyle, background: 'var(--overlay-strong)', flexDirection: 'column', zIndex: 2000 }}>
            <div style={{ width: '90%', height: '85%', background: 'var(--modal-bg)', border: '1px solid var(--brand-link)', borderRadius: '8px', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              <div style={{ padding: '0.8rem 1.2rem', background: 'var(--inner-bg)', borderBottom: '1px solid var(--inner-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: 'var(--accent-cyan)', fontWeight: 'bold', fontSize: '0.9rem' }}>
                  🎥 Active Telehealth Bridge: {activeCallRoom}
                </span>
                <button
                  onClick={() => setActiveCallRoom(null)}
                  style={{ background: '#c62828', color: '#fff', border: 'none', padding: '0.4rem 0.8rem', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}
                >
                  End Call & Disconnect
                </button>
              </div>
              <iframe
                src={`https://meet.jit.si/${activeCallRoom}#config.prejoinPageEnabled=false`}
                title="Telehealth Session"
                style={{ width: '100%', height: '100%', border: 'none' }}
                allow="camera; microphone; display-capture; autoplay; clipboard-write"
              />
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
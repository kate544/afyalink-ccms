import React, { useState, useEffect } from 'react';
import styles from './DoctorDashboard.module.css';
import API from '../../utils/api';
import { getMetricConfig, buildSeries, isAbnormal } from '../../utils/vitalsMetrics';
import TextSizeControl from '../TextSizeControl/TextSizeControl';

export default function DoctorDashboard({ userEmail, onSignOut }) {
  const [isHighContrast, setIsHighContrast] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [carePlanInput, setCarePlanInput] = useState('');
  const [activeCallRoom, setActiveCallRoom] = useState(null);

  //No more hardcoded seed patients. This now starts empty and is
  // populated entirely from GET /api/telemetry (doctor-only, JWT-authenticated),
  // reduced to the latest reading per patient. The old WebSocket + in-memory
  // demo array is gone — it pointed at endpoints that no longer exist on the
  // new Mongo backend.
  const [incomingPatients, setIncomingPatients] = useState([]);

  //Problem 1: the full set of readings the backend returns. The dashboard
  // used to receive every record on each poll and then discard everything but
  // each patient's latest, so the doctor had no way to see a trend. Keeping
  // the raw records lets the History view show longitudinal data.
  const [telemetryRecords, setTelemetryRecords] = useState([]);
  const [historyPatient, setHistoryPatient] = useState(null); // patient card whose history modal is open

  // 🔧 Care plans the doctor has saved, keyed by patient id. They used to live
  // only inside the telemetry card state, so they vanished on refresh and were
  // never visible to the patient. They now round-trip through /api/careplans.
  const [savedCarePlans, setSavedCarePlans] = useState({});

  //Poll real telemetry for this doctor's patients every 2 seconds
  // (matches the polling-interval spec) and collapse it to one card per
  // patient (their most recent reading).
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

            // Spike rules per spec: systolic > 140, diastolic > 90,
            // blood glucose > 10.0, SpO2 < 92, or hasSos === true.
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
              time: new Date(rec.recordedAt || rec.createdAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              }),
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

  //Refill requests, now via the authenticated API client against the
  // real GET /api/refills?status=Pending route (2-second poll per spec).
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

  //Missed Doses panel — this is the piece that was completely missing.
  // The backend route (GET /api/adherence?status=Missed) already existed;
  // nothing in this dashboard was calling it until now.
  const [missedDoses, setMissedDoses] = useState([]);

  useEffect(() => {
    const pollMissedDoses = async () => {
      try {
        const res = await API.get('/adherence', { params: { status: 'Missed' } });
        setMissedDoses(
          res.data.map((log) => ({
            id: log._id,
            patient: log.patient?.name || 'Unknown Patient',
            medication: log.prescription ? `${log.prescription.name} (${log.prescription.dosage})` : 'Unknown medication',
            scheduledFor: new Date(log.scheduledFor).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }),
          }))
        );
      } catch (err) {
        console.error('Missed-dose fetch error:', err);
      }
    };

    pollMissedDoses();
    const interval = setInterval(pollMissedDoses, 5000);
    return () => clearInterval(interval);
  }, []);

  //FIX: "Active SOS Alerts" used to be derived from incomingPatients'
  // hasSos flag — which only ever reflected stale telemetry spikes, not an
  // actual SOS button press. There was no backend route to ask "are there
  // active SOS alerts right now?" until this one. Polled aggressively (3s)
  // since this is the single most time-sensitive thing on the dashboard.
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

  //Matches the documented behavior: Acknowledge marks the alert resolved
  // with a timestamp, and it drops off this list on the next poll since the
  // query filters to status: 'Active'.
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

  // Load the care plans this doctor has already written so they persist.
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

  //Approve/Decline now go through the authenticated API client against
  // the real POST /api/refills/:id/resolve route.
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
        // Fall back to what the doctor typed if the response shape ever differs, so a
        // successful save can't be mistaken for a connection failure.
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
        // The server answered, so say exactly what it said.
        const serverMsg = err.response.data?.error || err.response.data?.message;
        alert(`❌ Could not save care plan (server replied ${err.response.status}${serverMsg ? `: ${serverMsg}` : ''}).`);
      } else {
        // No reply at all: the backend is down, crashed on startup, or unreachable.
        alert('❌ Could not reach the server. Check that the backend is running (and was restarted after adding the care plan routes).');
      }
    }
  };

  //Prescribe Medication modal state + handlers. This is the missing
  // piece that forced prescription creation through Postman. Opened from a
  // button on each patient's live-telemetry card, pre-filled with that
  // patient's real id/name.
  const [showPrescribeModal, setShowPrescribeModal] = useState(false);
  const [prescribeTarget, setPrescribeTarget] = useState(null); // { id, name }
  const [prescribeName, setPrescribeName] = useState('');
  const [prescribeDosage, setPrescribeDosage] = useState('');
  const [prescribeFrequency, setPrescribeFrequency] = useState('');
  const [prescribeTimes, setPrescribeTimes] = useState(''); // comma-separated "HH:MM"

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

      alert(`💊 Prescription saved for ${prescribeTarget.name}: ${prescribeName} (${prescribeDosage}).\nThe reminder cron will start scheduling doses within 15 minutes.`);
      setShowPrescribeModal(false);
    } catch (err) {
      console.error('Create prescription error:', err);
      const serverMsg = err.response?.data?.error;
      alert(serverMsg ? `❌ ${serverMsg}` : '❌ Could not save prescription — check backend connection.');
    }
  };

  //History modal data: this patient's readings, plus summary stats that
  // make a trend visible instead of a single isolated number.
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
  // The worst value depends on direction: highest for BP/glucose, lowest for SpO2.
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
    <div className={`${styles.pageWrapper} ${isHighContrast ? styles.highContrastTheme : styles.standardTheme}`}>
      <div className={styles.dashboardContainer}>

        <header className={styles.headerBlock} style={{ flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 className={styles.title}>🩺 AfyaLink CCMS</h1>
            <p className={styles.subtitle}>Connected Active Provider Control Node</p>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <TextSizeControl />
            <button
              className={styles.contrastBadge}
              onClick={() => setIsHighContrast(!isHighContrast)}
            >
              {isHighContrast ? 'HIGH CONTRAST: ON' : 'STANDARD DARK'}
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
            <div className={styles.statValue} style={{ color: '#ffb300' }}>
              {incomingPatients.filter(p => p.status === 'Spike').length} <span className={styles.statUnit}>Spikes</span>
            </div>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>🚨 Active SOS Alerts</span>
            <div className={styles.statValue} style={{ color: '#ff1744' }}>
              {sosAlerts.length} <span className={styles.statUnit}>Urgent</span>
            </div>
          </div>
          <div className={styles.statBox}>
            <span className={styles.statLabel}>Pending Refills</span>
            <div className={styles.statValue} style={{ color: '#00e5ff' }}>
              {refillRequests.length} <span className={styles.statUnit}>Requests</span>
            </div>
          </div>
          {/* 🆕 */}
          <div className={styles.statBox}>
            <span className={styles.statLabel}>💊 Missed Doses</span>
            <div className={styles.statValue} style={{ color: '#ff5252' }}>
              {missedDoses.length} <span className={styles.statUnit}>Today</span>
            </div>
          </div>
        </div>

        {sosAlerts.length > 0 && (
          <div style={{ background: 'rgba(255, 23, 68, 0.15)', border: '1px solid #ff1744', padding: '1rem', borderRadius: '8px', marginBottom: '1.5rem' }}>
            <h3 style={{ color: '#ff1744', margin: '0 0 0.5rem 0', fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              🚨 URGENT EMERGENCY DISPATCH ALERTS
            </h3>
            {sosAlerts.map(alertItem => (
              <div key={alertItem.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0,0,0,0.4)', padding: '0.6rem 1rem', borderRadius: '4px', marginBottom: '0.4rem' }}>
                <div style={{ fontSize: '0.85rem' }}>
                  <strong style={{ color: '#fff' }}>{alertItem.patientName}</strong>{' '}
                  <span style={{ color: '#ff1744' }}>🚨 SOS Flagged at {alertItem.triggeredAt}</span>
                  {!alertItem.smsDispatched && (
                    <span style={{ color: '#ff9800', marginLeft: '0.5rem', fontSize: '0.75rem' }}>(SMS not delivered)</span>
                  )}
                </div>
                <button
                  className={styles.actionBtn}
                  style={{ background: '#2e7d32', color: '#fff', border: 'none' }}
                  onClick={() => handleAcknowledgeAlert(alertItem.id, alertItem.patientName)}
                >
                  Acknowledge
                </button>
              </div>
            ))}
          </div>
        )}

        <div className={styles.streamSection}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 className={styles.sectionHeading} style={{ margin: 0 }}>Remote Telemetry Monitor Stream</h3>
            <span style={{ fontSize: '0.75rem', color: '#00c853', background: 'rgba(0, 200, 83, 0.1)', padding: '0.2rem 0.6rem', borderRadius: '4px', border: '1px solid #00c853', fontWeight: 'bold' }}>
              🔴 LIVE STREAM ACTIVE
            </span>
          </div>

          {incomingPatients.length === 0 ? (
            <p style={{ color: '#9aa1b3', fontSize: '0.85rem' }}>No patient telemetry yet — waiting for the first vitals log.</p>
          ) : (
            <div className={styles.patientGrid}>
              {incomingPatients.map((patient) => (
                <div key={patient.id} className={styles.patientCard} style={{ borderColor: patient.hasSos ? '#ff1744' : undefined }}>
                  <div className={styles.cardHeader}>
                    <div>
                      <h4 className={styles.patientName}>{patient.name}</h4>
                      <span className={styles.patientId}>ID: {patient.id} | {patient.condition}</span>
                    </div>
                    <span className={patient.status === 'Spike' ? styles.badgeSpike : styles.badgeNormal}>
                      ● {patient.status}
                    </span>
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

                  <div style={{ marginTop: '0.6rem', paddingTop: '0.6rem', borderTop: '1px solid #1e202e', fontSize: '0.78rem' }}>
                    <div style={{ color: patient.medTaken ? '#4caf50' : '#ff9800', fontWeight: 'bold' }}>
                      💊 Daily Dose: {patient.medTaken ? '✓ Recorded Taken' : '⚠️ Unconfirmed / Missed'}
                    </div>
                    {patient.notes && (
                      <div style={{ color: '#aaa', fontStyle: 'italic', marginTop: '0.2rem', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                        📝 "{patient.notes}"
                      </div>
                    )}
                  </div>

                  <div className={styles.cardFooter} style={{ gap: '0.5rem' }}>
                    <span className={styles.timeTag}>🕒 {patient.time}</span>
                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                      {/* 🆕 Problem 1: longitudinal reading history */}
                      <button
                        onClick={() => setHistoryPatient(patient)}
                        style={{ background: '#6a1b9a', color: '#fff', border: 'none', borderRadius: '4px', padding: '0.4rem 0.7rem', fontSize: '0.72rem', fontWeight: 'bold', cursor: 'pointer' }}
                      >
                        📈 History
                      </button>
                      <button
                        onClick={() => handleOpenPrescribe(patient)}
                        style={{ background: '#2e7d32', color: '#fff', border: 'none', borderRadius: '4px', padding: '0.4rem 0.7rem', fontSize: '0.72rem', fontWeight: 'bold', cursor: 'pointer' }}
                      >
                        💊 Prescribe
                      </button>
                      <button
                        className={styles.actionBtn}
                        onClick={() => handleReviewRecord(patient)}
                      >
                        [ Review & Care Plan ]
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem', marginTop: '1.5rem' }}>

          <div style={{ background: '#12131a', border: '1px solid #1e202e', padding: '1rem', borderRadius: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem' }}>
              <h3 className={styles.sectionHeading} style={{ color: '#00e5ff', margin: 0 }}>💊 Prescription Refill Requests</h3>
              <span style={{ fontSize: '0.7rem', color: '#00c853', background: 'rgba(0, 200, 83, 0.1)', padding: '0.15rem 0.5rem', borderRadius: '4px', border: '1px solid #00c853', fontWeight: 'bold' }}>
                🔴 LIVE
              </span>
            </div>
            {refillRequests.length === 0 ? (
              <p style={{ color: '#9aa1b3', fontSize: '0.85rem' }}>No pending refill requests.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                {refillRequests.map(req => (
                  <div key={req.id} style={{ background: '#0a0b0e', border: '1px solid #222533', padding: '0.8rem', borderRadius: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ color: '#fff', fontWeight: 'bold', fontSize: '0.85rem' }}>{req.medication} ({req.dosage})</div>
                      <div style={{ color: '#9aa1b3', fontSize: '0.78rem' }}>Patient: {req.patient} • {req.requestedOn}</div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                      <button onClick={() => handleApproveRefill(req.id, req.medication, req.patient)} style={{ background: '#2e7d32', color: '#fff', border: 'none', borderRadius: '4px', padding: '0.4rem 0.6rem', fontSize: '0.75rem', cursor: 'pointer', fontWeight: 'bold' }}>Approve</button>
                      <button onClick={() => handleDeclineRefill(req.id, req.medication, req.patient)} style={{ background: '#c62828', color: '#fff', border: 'none', borderRadius: '4px', padding: '0.4rem 0.6rem', fontSize: '0.75rem', cursor: 'pointer', fontWeight: 'bold' }}>Decline</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 🆕 Missed Doses panel — this is the "doctor can finally see
              adherence" piece. */}
          <div style={{ background: '#12131a', border: '1px solid #1e202e', padding: '1rem', borderRadius: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem' }}>
              <h3 className={styles.sectionHeading} style={{ color: '#ff5252', margin: 0 }}>⚠️ Missed Doses Today</h3>
              <span style={{ fontSize: '0.7rem', color: '#ff5252', background: 'rgba(255, 82, 82, 0.1)', padding: '0.15rem 0.5rem', borderRadius: '4px', border: '1px solid #ff5252', fontWeight: 'bold' }}>
                🔴 LIVE
              </span>
            </div>
            {missedDoses.length === 0 ? (
              <p style={{ color: '#9aa1b3', fontSize: '0.85rem' }}>No missed doses recorded today.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                {missedDoses.map(dose => (
                  <div key={dose.id} style={{ background: '#0a0b0e', border: '1px solid #3a1f24', padding: '0.8rem', borderRadius: '6px' }}>
                    <div style={{ color: '#fff', fontWeight: 'bold', fontSize: '0.85rem' }}>{dose.medication}</div>
                    <div style={{ color: '#9aa1b3', fontSize: '0.78rem' }}>Patient: {dose.patient}</div>
                    <div style={{ color: '#ff5252', fontSize: '0.75rem', marginTop: '0.2rem' }}>Scheduled: {dose.scheduledFor}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

        <div style={{ background: '#12131a', border: '1px solid #1e202e', padding: '1rem', borderRadius: '8px', marginTop: '1.5rem' }}>
          <h3 className={styles.sectionHeading} style={{ color: '#4caf50', marginBottom: '0.8rem' }}>📅 Scheduled Telehealth Sessions</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            {appointments.map(apt => (
              <div key={apt.id} style={{ background: '#0a0b0e', border: '1px solid #222533', padding: '0.8rem', borderRadius: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ color: '#fff', fontWeight: 'bold', fontSize: '0.85rem' }}>{apt.patient}</div>
                  <div style={{ color: '#9aa1b3', fontSize: '0.78rem' }}>Slot: {apt.slot}</div>
                </div>
                <button
                  onClick={() => {
                    const room = `AfyaLink-Consultation-${apt.patient.replace(/\s+/g, '')}`;
                    setActiveCallRoom(room);
                  }}
                  style={{ background: '#1565c0', color: '#fff', border: 'none', borderRadius: '4px', padding: '0.4rem 0.7rem', fontSize: '0.75rem', cursor: 'pointer', fontWeight: 'bold' }}
                >
                  Join Call
                </button>
              </div>
            ))}
          </div>
        </div>

        {selectedPatient && (
          <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
            <div style={{ background: '#12131a', border: '1px solid #2196f3', padding: '1.5rem', borderRadius: '8px', width: '480px', maxWidth: '90%' }}>
              <h3 style={{ color: '#2196f3', marginTop: 0, fontSize: '1.1rem' }}>📋 Care Plan: {selectedPatient.name}</h3>
              <p style={{ color: '#9aa1b3', fontSize: '0.82rem', marginBottom: '1rem' }}>ID: {selectedPatient.id} | Condition: {selectedPatient.condition}</p>

              <form onSubmit={handleSaveCarePlan}>
                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '0.4rem' }}>Physician Directives & Instructions</label>
                  <textarea
                    rows="4"
                    placeholder="e.g. Maintain a low-sodium diet and record readings each morning. Contact the clinic if systolic exceeds 140 for two days."
                    value={carePlanInput}
                    onChange={(e) => setCarePlanInput(e.target.value)}
                    style={{ width: '100%', background: '#0a0b0e', border: '1px solid #333', color: '#fff', padding: '0.6rem', borderRadius: '4px', fontSize: '0.85rem', resize: 'vertical' }}
                    required
                  />
                </div>

                <div style={{ display: 'flex', gap: '0.8rem', justifyContent: 'flex-end' }}>
                  <button type="submit" style={{ background: '#1565c0', color: '#fff', border: 'none', padding: '0.6rem 1.2rem', borderRadius: '4px', fontWeight: 'bold', cursor: 'pointer' }}>
                    Save Directive
                  </button>
                  <button type="button" onClick={() => setSelectedPatient(null)} style={{ background: 'transparent', color: '#aaa', border: '1px solid #444', padding: '0.6rem 1.2rem', borderRadius: '4px', cursor: 'pointer' }}>
                    Close
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* 🆕 MODAL: Patient Reading History (Problem 1 — longitudinal tracking) */}
        {historyPatient && (
          <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
            <div style={{ background: '#12131a', border: '1px solid #6a1b9a', padding: '1.5rem', borderRadius: '8px', width: '680px', maxWidth: '92%', maxHeight: '90vh', overflowY: 'auto' }}>
              <h3 style={{ color: '#ce93d8', marginTop: 0, marginBottom: '0.2rem' }}>📈 Reading History — {historyPatient.name}</h3>
              <p style={{ color: '#9aa1b3', fontSize: '0.82rem', marginTop: 0 }}>
                {historyPatient.condition} · plotting {historyCfg.label} ({historyCfg.unit})
              </p>

              {historyValues.length === 0 ? (
                <p style={{ color: '#9aa1b3', fontSize: '0.85rem' }}>No {historyCfg.label} readings recorded for this patient yet.</p>
              ) : (
                <>
                  <div style={{ display: 'flex', gap: '0.8rem', marginBottom: '0.8rem' }}>
                    {[
                      { label: 'Readings', value: historyValues.length },
                      { label: 'Average', value: historyAvg },
                      { label: historyCfg.direction === 'below' ? 'Lowest' : 'Peak', value: historyExtreme },
                      { label: 'Abnormal readings', value: historyAbnormal },
                    ].map((stat) => (
                      <div key={stat.label} style={{ flex: 1, background: '#0a0b0e', border: '1px solid #222533', borderRadius: '6px', padding: '0.6rem' }}>
                        <div style={{ color: '#9aa1b3', fontSize: '0.7rem', textTransform: 'uppercase' }}>{stat.label}</div>
                        <div style={{ color: '#fff', fontSize: '1.2rem', fontWeight: 'bold' }}>{stat.value}</div>
                      </div>
                    ))}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-around', height: '170px', borderLeft: '2px solid #444', borderBottom: '2px solid #444', padding: '0 0.5rem', marginTop: '0.5rem' }}>
                    {historySeries.map((item) => (
                      <div key={item.id} title={item.full} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%', flex: 1 }}>
                        <span style={{ fontSize: '0.72rem', color: '#fff', fontWeight: 'bold', marginBottom: '0.25rem' }}>{item.value}</span>
                        <div style={{ width: '24px', height: `${Math.min(92, (item.value / historyCfg.scaleMax) * 100)}%`, background: item.abnormal ? '#ffb300' : '#2196f3', borderRadius: '3px 3px 0 0' }} />
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-around', padding: '0.3rem 0.5rem 0', marginBottom: '0.8rem' }}>
                    {historySeries.map((item) => (
                      <div key={item.id} style={{ flex: 1, textAlign: 'center', color: '#9aa1b3', fontSize: '0.65rem', lineHeight: 1.3 }}>
                        {item.label}<br />{item.time}
                      </div>
                    ))}
                  </div>
                  <div style={{ background: 'rgba(239, 68, 68, 0.05)', border: '1px dashed #ef4444', borderRadius: '6px', color: '#ef4444', fontWeight: 'bold', fontSize: '0.8rem', padding: '0.6rem', marginBottom: '1rem' }}>
                    🎯 {historyCfg.thresholdText}
                  </div>
                </>
              )}

              <h4 style={{ color: '#aaa', fontSize: '0.8rem', textTransform: 'uppercase', margin: '0 0 0.5rem 0' }}>All recorded readings (newest first)</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', maxHeight: '220px', overflowY: 'auto' }}>
                {historyRecords.length === 0 ? (
                  <p style={{ color: '#9aa1b3', fontSize: '0.82rem' }}>No readings yet.</p>
                ) : (
                  historyRecords.slice(0, 25).map((r) => (
                    <div key={r._id} style={{ background: '#0a0b0e', border: '1px solid #222533', borderRadius: '6px', padding: '0.5rem 0.7rem', fontSize: '0.78rem' }}>
                      <div style={{ color: '#fff', fontWeight: 'bold' }}>{formatReading(r)}</div>
                      <div style={{ color: '#9aa1b3' }}>
                        {new Date(r.recordedAt || r.createdAt).toLocaleString()}
                        {' · '}Dose: {r.medicationTaken === false ? 'Missed' : 'Taken'}
                        {r.symptomNotes ? ` · "${r.symptomNotes}"` : ''}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div style={{ textAlign: 'right', marginTop: '1rem' }}>
                <button onClick={() => setHistoryPatient(null)} style={{ background: 'transparent', color: '#aaa', border: '1px solid #444', padding: '0.5rem 1rem', borderRadius: '4px', cursor: 'pointer' }}>
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 🆕 MODAL: Prescribe Medication */}
        {showPrescribeModal && prescribeTarget && (
          <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
            <div style={{ background: '#12131a', border: '1px solid #4caf50', padding: '1.5rem', borderRadius: '8px', width: '440px', maxWidth: '90%' }}>
              <h3 style={{ color: '#4caf50', marginTop: 0 }}>💊 Prescribe Medication</h3>
              <p style={{ color: '#9aa1b3', fontSize: '0.82rem', marginBottom: '1rem' }}>
                For: <strong style={{ color: '#fff' }}>{prescribeTarget.name}</strong>
              </p>

              <form onSubmit={handlePrescribeSubmit}>
                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '0.4rem' }}>Medication Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Amlodipine"
                    value={prescribeName}
                    onChange={(e) => setPrescribeName(e.target.value)}
                    required
                    style={{ width: '100%', background: '#0a0b0e', border: '1px solid #333', color: '#fff', padding: '0.6rem', borderRadius: '4px' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem', marginBottom: '1rem' }}>
                  <div>
                    <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '0.4rem' }}>Dosage</label>
                    <input
                      type="text"
                      placeholder="e.g. 5mg"
                      value={prescribeDosage}
                      onChange={(e) => setPrescribeDosage(e.target.value)}
                      required
                      style={{ width: '100%', background: '#0a0b0e', border: '1px solid #333', color: '#fff', padding: '0.6rem', borderRadius: '4px' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '0.4rem' }}>Frequency (display label)</label>
                    <input
                      type="text"
                      placeholder="e.g. Once Daily (Morning)"
                      value={prescribeFrequency}
                      onChange={(e) => setPrescribeFrequency(e.target.value)}
                      required
                      style={{ width: '100%', background: '#0a0b0e', border: '1px solid #333', color: '#fff', padding: '0.6rem', borderRadius: '4px' }}
                    />
                  </div>
                </div>

                <div style={{ marginBottom: '1.2rem' }}>
                  <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '0.4rem' }}>Dose Times (24hr, comma-separated)</label>
                  <input
                    type="text"
                    placeholder="e.g. 08:00, 20:00"
                    value={prescribeTimes}
                    onChange={(e) => setPrescribeTimes(e.target.value)}
                    required
                    style={{ width: '100%', background: '#0a0b0e', border: '1px solid #333', color: '#fff', padding: '0.6rem', borderRadius: '4px' }}
                  />
                  <p style={{ color: '#8f95a3', fontSize: '0.72rem', marginTop: '0.4rem', marginBottom: 0 }}>
                    The reminder system checks every 15 minutes and sends an SMS to the patient at each time listed.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '0.8rem', justifyContent: 'flex-end' }}>
                  <button type="submit" style={{ background: '#2e7d32', color: '#fff', border: 'none', padding: '0.6rem 1.2rem', borderRadius: '4px', fontWeight: 'bold', cursor: 'pointer' }}>
                    Save Prescription
                  </button>
                  <button type="button" onClick={() => setShowPrescribeModal(false)} style={{ background: 'transparent', color: '#aaa', border: '1px solid #444', padding: '0.6rem 1.2rem', borderRadius: '4px', cursor: 'pointer' }}>
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {activeCallRoom && (
          <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.92)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 2000 }}>
            <div style={{ width: '90%', height: '85%', background: '#12131a', border: '1px solid #2196f3', borderRadius: '8px', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>

              <div style={{ padding: '0.8rem 1.2rem', background: '#0a0b0e', borderBottom: '1px solid #222533', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#00e5ff', fontWeight: 'bold', fontSize: '0.9rem' }}>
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
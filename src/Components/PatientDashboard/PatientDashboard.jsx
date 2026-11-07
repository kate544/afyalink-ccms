import React, { useState, useEffect } from 'react';
import styles from './PatientDashboard.module.css';
import API from '../../utils/api';
import { getMetricConfig, buildSeries } from '../../utils/vitalsMetrics';
import TextSizeControl from '../TextSizeControl/TextSizeControl';
import { notify } from '../../utils/notify';
import { useLanguage } from '../../i18n/LanguageContext';
import LanguageToggle from '../LanguageToggle/LanguageToggle';

//Predefined Chronic Conditions
const CHRONIC_CONDITIONS = [
  'Hypertension (Stage 1)',
  'Hypertension (Stage 2)',
  'Type 2 Diabetes',
  'Type 1 Diabetes',
  'Asthma',
  'Chronic Kidney Disease (CKD)',
  'Coronary Artery Disease',
  'Heart Failure',
  'COPD',
  'Other'
];

export default function PatientDashboard({ userEmail, userName, onSignOut }) {
  const { t, lang } = useLanguage();
  const locale = lang === 'sw' ? 'sw-KE' : undefined;

  // Display-only labels. The stored values (condition names, meal context) stay
  // English so the doctor dashboard and the database logic keep working.
  const conditionLabel = (c) => {
    if (!c) return '';
    const label = t(`condition.${c}`);
    return label.startsWith('condition.') ? c : label;
  };
  const mealLabel = (m) => {
    if (!m) return '';
    const label = t(`meal.${m}`);
    return label.startsWith('meal.') ? m : label;
  };

  const [isHighContrast, setIsHighContrast] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  const [mpesaPhone, setMpesaPhone] = useState('');
  const [selectedSlot, setSelectedSlot] = useState('');

  // 🎥 Active Telehealth Room State
  const [activeCallRoom, setActiveCallRoom] = useState(null);

  // Clinical Profiles States
  // 🔧 Problem 1: no longer pre-filled with a made-up condition. The active
  // condition is taken from the patient's most recent real reading once the
  // history loads (see fetchHistory). tempCondition is only the dropdown
  // selection inside the "log vitals" modal.
  const [chronicCondition, setChronicCondition] = useState('');
  const [tempCondition, setTempCondition] = useState(CHRONIC_CONDITIONS[0]);

  // 🔧 Problem 1: "Current Vitals Baseline" is now the patient's latest REAL
  // reading, not hardcoded numbers (125/82, 450/98, 5.6). Empty until loaded.
  const [systolicBaseline, setSystolicBaseline] = useState('');
  const [diastolicBaseline, setDiastolicBaseline] = useState('');
  const [peakFlowBaseline, setPeakFlowBaseline] = useState('');
  const [spO2Baseline, setSpO2Baseline] = useState('');
  const [bloodGlucoseBaseline, setBloodGlucoseBaseline] = useState('');
  const [mealContextBaseline, setMealContextBaseline] = useState('');

  // Modal form input states (Dynamic Condition Inputs)
  const [systolic, setSystolic] = useState('');
  const [diastolic, setDiastolic] = useState('');
  const [peakFlow, setPeakFlow] = useState('');
  const [spO2, setSpO2] = useState('');
  const [bloodGlucose, setBloodGlucose] = useState('');
  const [mealContext, setMealContext] = useState('Fasting');
  const [medicationTakenToday, setMedicationTakenToday] = useState(true);
  const [symptomNotes, setSymptomNotes] = useState('');

  // 🔧 Problem 1: the Historical Evaluation Timeline used to be a hardcoded
  // demo array (note the duplicate "Mon") that reset on every refresh. It now
  // renders the patient's real readings from GET /telemetry/mine.
  const [telemetryHistory, setTelemetryHistory] = useState([]); // newest first
  const [historyLoaded, setHistoryLoaded] = useState(false);

  // 🔧 Care plan: the "Physician Instructions & Care Plan" box used to be
  // hardcoded text, so nothing the doctor wrote ever reached the patient.
  // It now shows the plan the doctor saved via POST /api/careplans.
  const [carePlan, setCarePlan] = useState(null);
  const [carePlanLoaded, setCarePlanLoaded] = useState(false);

  // 🆕 Active Prescriptions — now fetched from the real Prescription
  // collection via GET /prescriptions/mine instead of being hardcoded React
  // state. Starts empty until the first fetch resolves.
  const [prescriptions, setPrescriptions] = useState([]);

  // 🆕 Daily Medication Checklist — now fetched from the real AdherenceLog
  // collection via GET /adherence/mine (today's scheduled doses, generated
  // by the backend cron job) instead of being hardcoded and resetting on
  // every page refresh.
  const [adherenceLogs, setAdherenceLogs] = useState([]);

  // 💳 Dynamic Payment History Audit Trail
  const [paymentHistory, setPaymentHistory] = useState([
    { id: 'PAY-8821', date: '2026-08-10 (Mon) @ 09:15 AM', method: 'Safaricom M-Pesa', amount: 'KES 1,500', status: 'Completed', ref: 'RKT992810A' },
    { id: 'PAY-7719', date: '2026-07-25 (Sat) @ 04:30 PM', method: 'Paystack Card', amount: 'KES 1,500', status: 'Completed', ref: 'pstk_88102941' },
  ]);

  // Track refill status per-prescription: undefined | 'Pending' | 'Approved' | 'Declined'
  const [refillStatusMap, setRefillStatusMap] = useState({});

  // 🕒 Helper function to format current Day, Date & Time in real-time
  const getFormattedTimestamp = () => {
    const now = new Date();
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const dayName = days[now.getDay()];
    const isoDate = now.toISOString().split('T')[0];
    const formattedTime = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });

    return `${isoDate} (${dayName}) @ ${formattedTime}`;
  };

  // 📝 Helper function to log new transaction entry to paymentHistory
  const recordTransaction = (method, reference, amount = 'KES 1,500') => {
    const newReceipt = {
      id: `PAY-${Math.floor(1000 + Math.random() * 9000)}`,
      date: getFormattedTimestamp(),
      method: method,
      amount: amount,
      status: 'Completed',
      ref: reference
    };

    setPaymentHistory(prevHistory => [newReceipt, ...prevHistory]);
  };

  // Helper to extract initials for avatar
  const getInitials = (name, email) => {
    if (name && name.trim().length > 0) {
      const parts = name.split(' ');
      if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
      return name.substring(0, 2).toUpperCase();
    }
    return email ? email.substring(0, 2).toUpperCase() : 'PT';
  };

  const userInitials = getInitials(userName, userEmail);
  const displayName = userName || userEmail || 'Patient Account';

  // FIX: this used to be pure UI theater — window.confirm() then alert(),
  // with no network call at all. Nothing was ever sent to the backend, which
  // is why it never showed up on the doctor's dashboard no matter how many
  // times it was clicked. It now actually calls POST /api/alerts/sos.
  const handleEmergencyAlert = async () => {
    const confirmAlert = window.confirm(t('sos.confirm'));
    if (!confirmAlert) return;

    try {
      await API.post('/alerts/sos');
      notify(t('sos.sent'));
    } catch (err) {
      console.error('SOS dispatch error:', err);
      const serverMsg = err.response?.data?.error;
      notify(serverMsg ? `❌ ${serverMsg}` : t('sos.failed'));
    }
  };

  // 🆕 Prescription Refill Request Handler — now uses the authenticated API
  // client (so the JWT goes along automatically) and sends the real
  // Prescription _id along with the medication/dosage, instead of the old
  // unauthenticated fetch() hitting a legacy endpoint shape.
  const handleRefillRequest = async (prescriptionId, medName, dosage) => {
    try {
      await API.post('/refills', {
        prescription: prescriptionId,
        medication: medName,
        dosage: dosage,
        quantity: 1,
      });

      setRefillStatusMap(prev => ({ ...prev, [prescriptionId]: 'Pending' }));

      notify(t('refill.sent', { med: medName }));
    } catch (err) {
      console.error('Refill request error:', err);
      const serverMsg = err.response?.data?.error;
      notify(serverMsg ? `❌ ${serverMsg}` : t('refill.failed'));
    }
  };

  // 🆕 Fetch the patient's real prescriptions on mount and periodically,
  // so a prescription a doctor writes shows up here without a manual reload.
  useEffect(() => {
    const fetchPrescriptions = async () => {
      try {
        const res = await API.get('/prescriptions/mine');
        setPrescriptions(
          res.data.map((rx) => ({
            id: rx._id,
            name: rx.name,
            dosage: rx.dosage,
            freq: rx.frequency,
            status: 'Active',
          }))
        );
      } catch (err) {
        console.error('Prescription fetch error:', err);
      }
    };

    fetchPrescriptions();
    const interval = setInterval(fetchPrescriptions, 10000);
    return () => clearInterval(interval);
  }, []);

  // 🆕 Fetch today's adherence (dose checklist) log on mount and
  // periodically. This is what used to be hardcoded `dailyMedications`.
  useEffect(() => {
    const fetchAdherence = async () => {
      try {
        const res = await API.get('/adherence/mine');
        setAdherenceLogs(res.data);
      } catch (err) {
        console.error('Adherence fetch error:', err);
      }
    };

    fetchAdherence();
    const interval = setInterval(fetchAdherence, 5000);
    return () => clearInterval(interval);
  }, []);

  // 🆕 Patient marks a scheduled dose as taken — persists to AdherenceLog
  // instead of flipping a local checkbox that resets on refresh.
  const toggleMedication = async (logId) => {
    // Optimistic update so the checkbox responds immediately
    setAdherenceLogs(prev =>
      prev.map(log => (log._id === logId ? { ...log, status: 'Taken', takenAt: new Date().toISOString() } : log))
    );

    try {
      await API.post(`/adherence/${logId}/taken`);
    } catch (err) {
      console.error('Mark-taken error:', err);
      notify(t('doses.failed'));
      // Roll back the optimistic update on failure
      setAdherenceLogs(prev =>
        prev.map(log => (log._id === logId ? { ...log, status: 'Pending', takenAt: null } : log))
      );
    }
  };

  // Poll the backend for the status of THIS patient's refill requests
  useEffect(() => {
    const pollMyRefills = async () => {
      try {
        const res = await API.get('/refills/mine');
        const data = res.data;
        setRefillStatusMap((prev) => {
          const updated = { ...prev };
          prescriptions.forEach((rx) => {
            const latest = data.find((r) => r.medication.toLowerCase() === rx.name.toLowerCase());
            if (latest) updated[rx.id] = latest.status;
          });
          return updated;
        });
      } catch (err) {
        console.error('Refill status fetch error:', err);
      }
    };

    pollMyRefills();
    const interval = setInterval(pollMyRefills, 3000);
    return () => clearInterval(interval);
  }, [prescriptions]);

  // 🆕 Loads this patient's real reading history and derives from it:
  //   - the chart series,
  //   - each "Current Vitals Baseline" card (latest reading carrying that metric),
  //   - the active chronic condition (condition on the newest reading).
  const fetchHistory = async () => {
    try {
      const res = await API.get('/telemetry/mine');
      const records = res.data; // already sorted newest-first by the backend
      setTelemetryHistory(records);

      const latestWith = (key) =>
        records.find((r) => r[key] !== null && r[key] !== undefined && r[key] !== '');

      const sys = latestWith('systolic');
      const dia = latestWith('diastolic');
      const pf = latestWith('peakFlow');
      const sp = latestWith('spO2');
      const bg = latestWith('bloodGlucose');
      const mc = latestWith('mealContext');

      setSystolicBaseline(sys ? String(sys.systolic) : '');
      setDiastolicBaseline(dia ? String(dia.diastolic) : '');
      setPeakFlowBaseline(pf ? String(pf.peakFlow) : '');
      setSpO2Baseline(sp ? String(sp.spO2) : '');
      setBloodGlucoseBaseline(bg ? String(bg.bloodGlucose) : '');
      setMealContextBaseline(mc ? mc.mealContext : '');

      const withCondition = records.find((r) => r.condition);
      if (withCondition) setChronicCondition(withCondition.condition);
    } catch (err) {
      console.error('History fetch error:', err);
    } finally {
      setHistoryLoaded(true);
    }
  };

  // Load on mount, then refresh every 30s (also refreshed right after each save).
  useEffect(() => {
    fetchHistory();
    const interval = setInterval(fetchHistory, 30000);
    return () => clearInterval(interval);
  }, []);

  // Loads the care plan the doctor wrote for this patient (null if none yet).
  useEffect(() => {
    const fetchCarePlan = async () => {
      try {
        const res = await API.get('/careplans/mine');
        setCarePlan(res.data || null);
      } catch (err) {
        console.error('Care plan fetch error:', err);
      } finally {
        setCarePlanLoaded(true);
      }
    };

    fetchCarePlan();
    const interval = setInterval(fetchCarePlan, 15000);
    return () => clearInterval(interval);
  }, []);

  const handleOpenSettings = () => {
    setTempCondition(CHRONIC_CONDITIONS.includes(chronicCondition) ? chronicCondition : CHRONIC_CONDITIONS[0]);
    setSystolic('');
    setDiastolic('');
    setPeakFlow('');
    setSpO2('');
    setBloodGlucose('');
    setMealContext('Fasting');
    setMedicationTakenToday(true);
    setSymptomNotes('');
    setShowModal(true);
  };

  // handleSaveProfile posts the reading to the real /telemetry route through
  // the authenticated API client. The backend derives `patient` from the JWT.
  //
  // 🔧 Problem 1 fixes:
  //  - Blank fields used to silently fall back to the previous baseline, so a
  //    save could log an invented or duplicate reading. Real values are now
  //    required for the selected condition.
  //  - Chart/baseline are no longer faked locally; after a successful save we
  //    re-fetch the real history so the UI shows exactly what the database holds.
  //  - The active condition only changes once the save actually succeeded.
  const handleSaveProfile = async (e) => {
    e.preventDefault();

    const isRespiratoryCondition = tempCondition === 'Asthma' || tempCondition === 'COPD';
    const isDiabetesCondition = tempCondition.includes('Diabetes');

    if (isRespiratoryCondition) {
      if (!peakFlow || !spO2) {
        notify(t('vitals.errPeak'));
        return;
      }
    } else if (isDiabetesCondition) {
      if (!bloodGlucose) {
        notify(t('vitals.errGlucose'));
        return;
      }
    } else if (!systolic || !diastolic) {
      notify(t('vitals.errBP'));
      return;
    }

    let summaryMsg = t('vitals.summary', { condition: conditionLabel(tempCondition) });
    if (isRespiratoryCondition) {
      summaryMsg += t('vitals.sumResp', { pf: peakFlow, sp: spO2 });
    } else if (isDiabetesCondition) {
      summaryMsg += t('vitals.sumDiab', { bg: bloodGlucose, meal: mealLabel(mealContext) });
    } else {
      summaryMsg += t('vitals.sumBP', { sys: systolic, dia: diastolic });
    }

    if (symptomNotes) {
      summaryMsg += t('vitals.sumNotes', { notes: symptomNotes });
    }
    summaryMsg += t('vitals.sumAdherence', {
      status: medicationTakenToday ? t('vitals.taken') : t('vitals.missed'),
    });

    const telemetryPayload = {
      metricType: isRespiratoryCondition ? 'respiratory' : isDiabetesCondition ? 'blood_glucose' : 'blood_pressure',
      condition: tempCondition,
      symptomNotes,
      medicationTaken: medicationTakenToday,
      hasSos: false,
      unit: isRespiratoryCondition ? 'L/min' : isDiabetesCondition ? 'mmol/L' : 'mmHg',
    };

    if (isRespiratoryCondition) {
      telemetryPayload.peakFlow = Number(peakFlow);
      telemetryPayload.spO2 = Number(spO2);
    } else if (isDiabetesCondition) {
      telemetryPayload.bloodGlucose = Number(bloodGlucose);
      telemetryPayload.mealContext = mealContext;
    } else {
      telemetryPayload.systolic = Number(systolic);
      telemetryPayload.diastolic = Number(diastolic);
    }

    try {
      await API.post('/telemetry', telemetryPayload);
      setChronicCondition(tempCondition);
      await fetchHistory();
      notify(summaryMsg);
      setShowModal(false);
    } catch (err) {
      console.error('Telemetry sync error:', err);
      const serverMsg = err.response?.data?.error;
      notify(serverMsg ? `❌ ${serverMsg}` : t('vitals.saveFailed'));
      // Deliberately leave the modal open on failure so the patient's entry isn't lost.
    }
  };

  // 📅 Book Appointment Handler connected to Telehealth Bridge
  const handleBookAppointment = (e) => {
    e.preventDefault();
    if (!selectedSlot) return;

    const formattedName = displayName.replace(/\s+/g, '');
    const room = `AfyaLink-Consultation-${formattedName}`;

    setShowScheduleModal(false);
    setActiveCallRoom(room);
  };

  // Safaricom Daraja STK Push Handler Pipeline
  const handleMpesaPayment = async () => {
    if (!mpesaPhone) return notify(t('pay.needPhone'));
    try {
      const response = await fetch('http://localhost:5000/api/mpesa/stk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: mpesaPhone })
      });
      const data = await response.json();
      if (response.ok) {
        const mpesaRef = data.CheckoutRequestID || `STK${Math.random().toString(36).substring(2, 9).toUpperCase()}`;
        recordTransaction('Safaricom M-Pesa', mpesaRef);

        notify(t('pay.stkSent'));
        setShowPaymentModal(false);
      } else {
        notify(t('pay.gatewayError', { error: data.error || t('pay.checkLogs') }));
      }
    } catch (err) {
      console.error(err);
      notify(t('pay.networkError'));
    }
  };

  // Paystack Popup Handler Pipeline
  const handlePaystackPayment = async () => {
    try {
      const res = await fetch('http://localhost:5000/api/paystack/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: userEmail || 'patient@example.com', amount: 1500 })
      });
      const data = await res.json();

      if (!res.ok || !data.status || !data.data || !data.data.access_code) {
        notify(t('pay.paystackFail', { reason: data.message ? t('pay.reason', { message: data.message }) : '' }));
        return;
      }

      if (!window.PaystackPop) {
        const script = document.createElement('script');
        script.src = 'https://js.paystack.co/v2/inline.js';
        script.onload = () => triggerPopup(data.data.access_code);
        document.body.appendChild(script);
      } else {
        triggerPopup(data.data.access_code);
      }
    } catch (err) {
      console.error('Paystack Error:', err);
      notify(t('pay.paystackConnect'));
    }
  };

  // Paystack Popup Callback Handling
  const triggerPopup = (accessCode) => {
    const popup = new window.PaystackPop();
    popup.checkout({
      accessCode: accessCode,
      onSuccess: (transaction) => {
        recordTransaction('Paystack Card', transaction.reference);

        notify(t('pay.success', { ref: transaction.reference }));
        setShowPaymentModal(false);
      },
      onCancel: () => notify(t('pay.cancelled'))
    });
  };

  const isRespiratoryActive = chronicCondition === 'Asthma' || chronicCondition === 'COPD';
  const isDiabetesActive = chronicCondition.includes('Diabetes');

  // Derived display values (guarded so an empty baseline never reads as "0").
  const hasVal = (v) => v !== '' && v !== null && v !== undefined;
  const systolicHigh = hasVal(systolicBaseline) && Number(systolicBaseline) > 140;
  const spO2Low = hasVal(spO2Baseline) && Number(spO2Baseline) < 92;
  const glucoseHigh = hasVal(bloodGlucoseBaseline) && Number(bloodGlucoseBaseline) > 10;
  const noReading = <span style={{ color: '#9aa1b3', fontSize: '0.85rem' }}>● {t('baseline.noReading')}</span>;

  // Chart: the metric plotted depends on the patient's condition.
  const metricCfg = getMetricConfig(chronicCondition);
  const metricLabel = t(`metric.${metricCfg.key}`);
  const chartSeries = buildSeries(telemetryHistory, metricCfg, 7, locale);

  return (
    <div lang={lang} className={`${styles.pageWrapper} ${isHighContrast ? styles.highContrastTheme : styles.standardTheme}`}>
      <div className={styles.dashboardContainer}>

        {/* Header Block Layer */}
        <header className={styles.headerBlock} style={{ flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 className={styles.title}>AfyaLink CCMS</h1>
            <p className={styles.subtitle}>{t('header.subtitle')}</p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <LanguageToggle />
            <TextSizeControl />
            <button className={styles.contrastBadge} onClick={() => setIsHighContrast(!isHighContrast)}>
              {isHighContrast ? t('header.contrastOn') : t('header.contrastOff')}
            </button>
            <button
              onClick={handleEmergencyAlert}
              aria-label={t('sos.aria')}
              style={{
                background: '#c62828',
                color: '#fff',
                border: 'none',
                borderRadius: '6px',
                padding: '0.4rem 0.8rem',
                fontWeight: 'bold',
                cursor: 'pointer',
                boxShadow: '0 0 10px rgba(255, 23, 68, 0.4)'
              }}
            >
              🚨 {t('sos.button')}
            </button>
          </div>
        </header>

        {/* User Profile Info Row */}
        <div className={styles.userRow}>
          <div className={styles.profileMeta}>
            <div className={styles.avatar}>{userInitials}</div>
            <div>
              <div className={styles.profileName} style={{ textTransform: 'capitalize' }}>
                {displayName}
              </div>
              {/* 🆕 Dropped the hardcoded "AMB-2026-049" ID — the backend now
                  identifies the patient from the JWT, not a fake display ID.
                  Showing the account email here instead. */}
              <div className={styles.profileId}>
                {userEmail} | <span className={styles.conditionHighlight}>📋 {chronicCondition ? conditionLabel(chronicCondition) : t('profile.noCondition')}</span>
              </div>
            </div>
          </div>
          <button className={styles.logoutBtn} onClick={onSignOut}>{t('common.signOut')}</button>
        </div>

        {/* Main Dashboard Grid Layout */}
        <div className={styles.dashboardGrid}>
          {/* Left Column: Metrics & Daily Med Schedule */}
          <div>
            <h3 className={styles.sectionHeading}>{t('baseline.heading')}</h3>

            {isRespiratoryActive ? (
              <>
                <div className={styles.metricCard}>
                  <span className={styles.cardLabel}>{t('baseline.peakFlow')}</span>
                  <div className={styles.cardValue}>{hasVal(peakFlowBaseline) ? peakFlowBaseline : '--'} <span className={styles.unit}>L/min</span></div>
                  {hasVal(peakFlowBaseline) ? <span className={styles.statusGood}>● {t('status.latest')}</span> : noReading}
                </div>
                <div className={styles.metricCard}>
                  <span className={styles.cardLabel}>{t('baseline.spO2')}</span>
                  <div className={styles.cardValue}>{hasVal(spO2Baseline) ? spO2Baseline : '--'} <span className={styles.unit}>%</span></div>
                  {hasVal(spO2Baseline) ? (
                    <span className={spO2Low ? styles.statusSpike : styles.statusGood}>
                      ● {spO2Low ? t('status.low') : t('status.stable')}
                    </span>
                  ) : noReading}
                </div>
              </>
            ) : isDiabetesActive ? (
              <>
                <div className={styles.metricCard}>
                  <span className={styles.cardLabel}>{t('baseline.glucose')}</span>
                  <div className={styles.cardValue}>{hasVal(bloodGlucoseBaseline) ? bloodGlucoseBaseline : '--'} <span className={styles.unit}>mmol/L</span></div>
                  {hasVal(bloodGlucoseBaseline) ? (
                    <span className={glucoseHigh ? styles.statusSpike : styles.statusGood}>
                      ● {glucoseHigh ? t('status.elevated') : t('status.normal')}
                    </span>
                  ) : noReading}
                </div>
                <div className={styles.metricCard}>
                  <span className={styles.cardLabel}>{t('baseline.mealContext')}</span>
                  <div className={styles.cardValue} style={{ fontSize: '1.1rem' }}>{hasVal(mealContextBaseline) ? mealLabel(mealContextBaseline) : '--'}</div>
                  {hasVal(mealContextBaseline) ? <span className={styles.statusGood}>● {t('status.latest')}</span> : noReading}
                </div>
              </>
            ) : (
              <>
                <div className={styles.metricCard}>
                  <span className={styles.cardLabel}>{t('baseline.systolic')}</span>
                  <div className={styles.cardValue}>{hasVal(systolicBaseline) ? systolicBaseline : '--'} <span className={styles.unit}>mmHg</span></div>
                  {hasVal(systolicBaseline) ? (
                    <span className={systolicHigh ? styles.statusSpike : styles.statusGood}>
                      ● {systolicHigh ? t('status.elevated') : t('status.normal')}
                    </span>
                  ) : noReading}
                </div>
                <div className={styles.metricCard}>
                  <span className={styles.cardLabel}>{t('baseline.diastolic')}</span>
                  <div className={styles.cardValue}>{hasVal(diastolicBaseline) ? diastolicBaseline : '--'} <span className={styles.unit}>mmHg</span></div>
                  {hasVal(diastolicBaseline) ? <span className={styles.statusGood}>● {t('status.latest')}</span> : noReading}
                </div>
              </>
            )}

            {/* ⏰ Daily Medication Checklist Card — 🆕 now driven by real
                AdherenceLog records from the backend cron job instead of
                hardcoded state. */}
            <div className={styles.metricCard} style={{ marginTop: '1rem' }}>
              <span className={styles.cardLabel} style={{ color: '#00e5ff' }}>⏰ {t('doses.heading')}</span>
              <div style={{ marginTop: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {adherenceLogs.length === 0 ? (
                  <p style={{ color: '#9aa1b3', fontSize: '0.78rem', margin: 0 }}>
                    {t('doses.empty')}
                  </p>
                ) : (
                  adherenceLogs.map(log => {
                    const taken = log.status === 'Taken';
                    const missed = log.status === 'Missed';
                    const label = log.prescription
                      ? `${log.prescription.name} (${log.prescription.dosage})`
                      : t('doses.unknown');
                    const timeLabel = new Date(log.scheduledFor).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });

                    return (
                      <div key={log._id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'rgba(255,255,255,0.03)', padding: '0.5rem', borderRadius: '4px' }}>
                        <div style={{ fontSize: '0.82rem' }}>
                          <div style={{
                            color: taken ? '#4caf50' : missed ? '#ff1744' : '#fff',
                            textDecoration: taken ? 'line-through' : 'none',
                            fontWeight: 'bold'
                          }}>
                            {label}
                          </div>
                          <div style={{ color: '#9aa1b3', fontSize: '0.75rem' }}>
                            {timeLabel}{missed && t('doses.missed')}
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={taken}
                          disabled={taken}
                          aria-label={t('doses.markAria', { label, time: timeLabel })}
                          onChange={() => toggleMedication(log._id)}
                          style={{ cursor: taken ? 'default' : 'pointer', accentColor: '#4caf50', width: '16px', height: '16px' }}
                        />
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Historical Graph & Doctor Care Plan */}
          <div>
            <div className={styles.chartContainer}>
              <h3 className={styles.sectionHeading}>{t('chart.heading', { label: metricLabel, unit: metricCfg.unit })}</h3>

              {chartSeries.length === 0 ? (
                <p style={{ color: '#9aa1b3', fontSize: '0.85rem', margin: '1rem 0' }}>
                  {historyLoaded
                    ? t('chart.empty')
                    : t('chart.loading')}
                </p>
              ) : (
                <div
                  className={styles.chartTrack}
                  role="img"
                  aria-label={t('chart.aria', { label: metricLabel, list: chartSeries.map((i) => `${t('chart.item', { value: i.value, unit: metricCfg.unit, date: i.label, time: i.time })}${i.abnormal ? t('chart.abnormal') : ''}`).join('; ') })}
                >
                  {chartSeries.map((item) => (
                    <div key={item.id} className={styles.barWrapper} title={item.full}>
                      <span className={styles.barValue}>{item.value}</span>
                      <div
                        className={`${styles.bar} ${item.abnormal ? styles.barSpike : ''}`}
                        style={{ height: `${Math.min(100, (item.value / metricCfg.scaleMax) * 100)}%` }}
                      />
                      <span className={styles.barDay}>
                        {item.label}
                        <br />
                        <span style={{ fontSize: '0.7rem', fontWeight: 'normal' }}>{item.time}</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className={styles.targetLine}>
                🎯 {t(`threshold.${metricCfg.key}`)}
              </div>
            </div>

            {/* 🩺 Doctor's Clinical Notes & Instructions Card */}
            <div className={styles.chartContainer} style={{ marginTop: '1rem', padding: '1rem' }}>
              <h3 className={styles.sectionHeading} style={{ color: '#00e5ff', marginBottom: '0.5rem' }}>👨‍⚕️ {t('careplan.heading')}</h3>
              {carePlan ? (
                <>
                  <p style={{ color: '#d0d5dd', fontSize: '0.85rem', lineHeight: '1.4', margin: 0, whiteSpace: 'pre-wrap' }}>
                    {carePlan.content}
                  </p>
                  <div style={{ color: '#9aa1b3', fontSize: '0.75rem', marginTop: '0.6rem', textAlign: 'right' }}>
                    {t('careplan.updatedBy', { doctor: carePlan.doctor?.name || t('careplan.yourDoctor'), date: new Date(carePlan.updatedAt).toLocaleString(locale) })}
                  </div>
                </>
              ) : (
                <p style={{ color: '#9aa1b3', fontSize: '0.85rem', margin: 0 }}>
                  {carePlanLoaded
                    ? t('careplan.none')
                    : t('careplan.loading')}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* 💊 Active Prescriptions & Refill Management Section — 🆕 now
            driven by real Prescription records fetched from the backend. */}
        <div style={{ marginTop: '1.5rem', background: '#12131a', border: '1px solid #1e202e', padding: '1rem', borderRadius: '8px' }}>
          <h3 className={styles.sectionHeading} style={{ marginBottom: '0.8rem' }}>💊 {t('rx.heading')}</h3>
          {prescriptions.length === 0 ? (
            <p style={{ color: '#9aa1b3', fontSize: '0.85rem' }}>{t('rx.empty')}</p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
              {prescriptions.map(item => {
                const refillStatus = refillStatusMap[item.id];

                const statusLabel =
                  refillStatus === 'Pending' ? t('rx.refillRequested') :
                  refillStatus === 'Approved' ? t('rx.refillApproved') :
                  refillStatus === 'Declined' ? t('rx.refillDeclined') :
                  t('rx.active');

                const statusColor =
                  refillStatus === 'Pending' ? '#ff9800' :
                  refillStatus === 'Approved' ? '#4caf50' :
                  refillStatus === 'Declined' ? '#ff1744' :
                  (item.status === 'Active' ? '#4caf50' : '#ff9800');

                const buttonLabel =
                  refillStatus === 'Pending' ? t('rx.btnRequested') :
                  refillStatus === 'Approved' ? t('rx.btnApproved') :
                  refillStatus === 'Declined' ? t('rx.btnAgain') :
                  t('rx.btnRequest');

                const buttonDisabled = refillStatus === 'Pending' || refillStatus === 'Approved';

                return (
                  <div key={item.id} style={{ background: '#0a0b0e', border: '1px solid #222533', padding: '0.8rem', borderRadius: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ color: '#fff', fontWeight: 'bold' }}>{item.name} ({item.dosage})</div>
                      <div style={{ color: '#9aa1b3', fontSize: '0.78rem' }}>{item.freq}</div>
                      <div style={{ color: statusColor, fontSize: '0.72rem', fontWeight: 'bold', marginTop: '0.2rem' }}>
                        ● {statusLabel}
                      </div>
                    </div>
                    <button
                      onClick={() => handleRefillRequest(item.id, item.name, item.dosage)}
                      disabled={buttonDisabled}
                      style={{
                        background: buttonDisabled ? '#33384f' : '#1565c0',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '4px',
                        padding: '0.4rem 0.8rem',
                        fontWeight: 'bold',
                        cursor: buttonDisabled ? 'default' : 'pointer',
                        fontSize: '0.75rem'
                      }}
                    >
                      {buttonLabel}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 🔘 ACTION TOOLBAR BUTTONS */}
        <div style={{ marginTop: '1.2rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.8rem' }}>
          <button
            onClick={handleOpenSettings}
            style={{
              background: '#1565c0',
              color: '#fff',
              border: 'none',
              padding: '0.85rem 1rem',
              borderRadius: '6px',
              fontWeight: 'bold',
              cursor: 'pointer',
              fontSize: '0.82rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.4rem',
              boxShadow: '0 2px 8px rgba(33, 150, 243, 0.3)'
            }}
          >
            [+] {t('toolbar.log')}
          </button>

          <button
            onClick={() => setShowScheduleModal(true)}
            style={{
              background: '#12131a',
              color: '#fff',
              border: '1px solid #33384f',
              padding: '0.85rem 1rem',
              borderRadius: '6px',
              fontWeight: 'bold',
              cursor: 'pointer',
              fontSize: '0.82rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.4rem'
            }}
          >
            [📅] {t('toolbar.schedule')}
          </button>

          <button
            onClick={() => setShowPaymentModal(true)}
            style={{
              background: '#ffffff',
              color: '#12131a',
              border: 'none',
              padding: '0.85rem 1rem',
              borderRadius: '6px',
              fontWeight: 'bold',
              cursor: 'pointer',
              fontSize: '0.82rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.4rem'
            }}
          >
            💳 {t('toolbar.pay')}
          </button>

          <button
            onClick={() => setShowHistoryModal(true)}
            style={{
              background: '#12131a',
              color: '#2196f3',
              border: '1px solid #2196f3',
              padding: '0.85rem 1rem',
              borderRadius: '6px',
              fontWeight: 'bold',
              cursor: 'pointer',
              fontSize: '0.82rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.4rem'
            }}
          >
            📜 {t('toolbar.receipts')}
          </button>
        </div>

        {/* 🩺 MODAL 1: Dynamic Log Vitals & Chronic Condition */}
        {showModal && (
          <div role="dialog" aria-modal="true" aria-label={t('vitals.dialog')} style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
            <div style={{ background: '#12131a', border: '1px solid #2196f3', padding: '1.5rem', borderRadius: '8px', width: '440px', maxWidth: '90%', maxHeight: '90vh', overflowY: 'auto' }}>
              <h3 style={{ color: '#2196f3', marginTop: 0 }}>🩺 {t('vitals.title')}</h3>
              <form onSubmit={handleSaveProfile}>

                {/* Condition Selector */}
                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '0.4rem' }}>{t('vitals.condition')}</label>
                  <select aria-label={t('vitals.conditionAria')} value={tempCondition} onChange={(e) => setTempCondition(e.target.value)} style={{ width: '100%', background: '#0a0b0e', border: '1px solid #333', color: '#fff', padding: '0.6rem', borderRadius: '4px' }}>
                    {CHRONIC_CONDITIONS.map((cond, idx) => (
                      <option key={idx} value={cond}>{conditionLabel(cond)}</option>
                    ))}
                  </select>
                </div>

                {/* Condition-Specific Input Fields */}
                {(tempCondition === 'Asthma' || tempCondition === 'COPD') ? (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem', marginBottom: '1rem' }}>
                    <div>
                      <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '0.4rem' }}>{t('vitals.peakFlow')}</label>
                      <input aria-label={t('vitals.peakFlowAria')} type="number" placeholder="450" value={peakFlow} onChange={(e) => setPeakFlow(e.target.value)} style={{ width: '100%', background: '#0a0b0e', border: '1px solid #333', color: '#fff', padding: '0.6rem', borderRadius: '4px' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '0.4rem' }}>{t('vitals.spO2')}</label>
                      <input aria-label={t('vitals.spO2Aria')} type="number" placeholder="98" value={spO2} onChange={(e) => setSpO2(e.target.value)} style={{ width: '100%', background: '#0a0b0e', border: '1px solid #333', color: '#fff', padding: '0.6rem', borderRadius: '4px' }} />
                    </div>
                  </div>
                ) : tempCondition.includes('Diabetes') ? (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem', marginBottom: '1rem' }}>
                    <div>
                      <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '0.4rem' }}>{t('vitals.glucose')}</label>
                      <input aria-label={t('vitals.glucoseAria')} type="number" step="0.1" placeholder="5.6" value={bloodGlucose} onChange={(e) => setBloodGlucose(e.target.value)} style={{ width: '100%', background: '#0a0b0e', border: '1px solid #333', color: '#fff', padding: '0.6rem', borderRadius: '4px' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '0.4rem' }}>{t('baseline.mealContext')}</label>
                      <select aria-label={t('vitals.mealAria')} value={mealContext} onChange={(e) => setMealContext(e.target.value)} style={{ width: '100%', background: '#0a0b0e', border: '1px solid #333', color: '#fff', padding: '0.6rem', borderRadius: '4px' }}>
                        <option value="Fasting">{t('meal.Fasting')}</option>
                        <option value="Post-Meal (2 hrs)">{t('meal.Post-Meal (2 hrs)')}</option>
                        <option value="Random">{t('meal.Random')}</option>
                      </select>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem', marginBottom: '1rem' }}>
                    <div>
                      <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '0.4rem' }}>{t('vitals.systolic')}</label>
                      <input aria-label={t('vitals.systolicAria')} type="number" placeholder="120" value={systolic} onChange={(e) => setSystolic(e.target.value)} style={{ width: '100%', background: '#0a0b0e', border: '1px solid #333', color: '#fff', padding: '0.6rem', borderRadius: '4px' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '0.4rem' }}>{t('vitals.diastolic')}</label>
                      <input aria-label={t('vitals.diastolicAria')} type="number" placeholder="80" value={diastolic} onChange={(e) => setDiastolic(e.target.value)} style={{ width: '100%', background: '#0a0b0e', border: '1px solid #333', color: '#fff', padding: '0.6rem', borderRadius: '4px' }} />
                    </div>
                  </div>
                )}

                {/* Medication Adherence Checkbox */}
                <div style={{ marginBottom: '1rem', background: 'rgba(255,255,255,0.03)', padding: '0.6rem', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <label htmlFor="modalMedCheck" style={{ color: '#fff', fontSize: '0.8rem', cursor: 'pointer' }}>
                    💊 {t('vitals.tookMeds')}
                  </label>
                  <input
                    id="modalMedCheck"
                    type="checkbox"
                    checked={medicationTakenToday}
                    onChange={(e) => setMedicationTakenToday(e.target.checked)}
                    style={{ cursor: 'pointer', accentColor: '#4caf50', width: '16px', height: '16px' }}
                  />
                </div>

                {/* Symptom / Notes Log Input */}
                <div style={{ marginBottom: '1.2rem' }}>
                  <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '0.4rem' }}>{t('vitals.notes')}</label>
                  <textarea
                    rows="2"
                    aria-label={t('vitals.notesAria')}
                    placeholder={t('vitals.notesPlaceholder')}
                    value={symptomNotes}
                    onChange={(e) => setSymptomNotes(e.target.value)}
                    style={{ width: '100%', background: '#0a0b0e', border: '1px solid #333', color: '#fff', padding: '0.6rem', borderRadius: '4px', resize: 'vertical' }}
                  />
                </div>

                {/* Modal Buttons */}
                <div style={{ display: 'flex', gap: '0.8rem', justifyContent: 'flex-end' }}>
                  <button type="submit" style={{ background: '#1565c0', color: '#fff', border: 'none', padding: '0.6rem 1.2rem', borderRadius: '4px', fontWeight: 'bold', cursor: 'pointer' }}>
                    {t('vitals.save')}
                  </button>
                  <button type="button" onClick={() => setShowModal(false)} style={{ background: 'transparent', color: '#aaa', border: '1px solid #444', padding: '0.6rem 1.2rem', borderRadius: '4px', cursor: 'pointer' }}>
                    {t('common.cancel')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* 📅 MODAL 2: Telehealth Booking */}
        {showScheduleModal && (
          <div role="dialog" aria-modal="true" aria-label={t('schedule.dialog')} style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
            <div style={{ background: '#12131a', border: '1px solid #2196f3', padding: '1.5rem', borderRadius: '8px', width: '400px', maxWidth: '90%' }}>
              <h3 style={{ color: '#2196f3', marginTop: 0 }}>📅 {t('schedule.title')}</h3>
              <form onSubmit={handleBookAppointment}>
                <div style={{ marginBottom: '1rem' }}>
                  <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '0.4rem' }}>{t('schedule.select')}</label>
                  <select aria-label={t('schedule.aria')} value={selectedSlot} onChange={(e) => setSelectedSlot(e.target.value)} required style={{ width: '100%', background: '#0a0b0e', border: '1px solid #333', color: '#fff', padding: '0.6rem', borderRadius: '4px' }}>
                    <option value="">{t('schedule.choose')}</option>
                    <option value="Today at 2:00 PM (EAT)">{t('schedule.today')}</option>
                    <option value="Tomorrow at 10:00 AM (EAT)">{t('schedule.tomorrow')}</option>
                  </select>
                </div>
                <div style={{ display: 'flex', gap: '0.8rem', justifyContent: 'flex-end' }}>
                  <button type="submit" style={{ background: '#1565c0', color: '#fff', border: 'none', padding: '0.6rem 1.2rem', borderRadius: '4px', fontWeight: 'bold', cursor: 'pointer' }}>
                    {t('schedule.connect')}
                  </button>
                  <button type="button" onClick={() => setShowScheduleModal(false)} style={{ background: 'transparent', color: '#aaa', border: '1px solid #444', padding: '0.6rem 1.2rem', borderRadius: '4px', cursor: 'pointer' }}>
                    {t('common.cancel')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* 💳 MODAL 3: Pay Consultation Fee Gateway */}
        {showPaymentModal && (
          <div role="dialog" aria-modal="true" aria-label={t('pay.dialog')} style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
            <div style={{ background: '#12131a', border: '1px solid #4caf50', padding: '1.5rem', borderRadius: '8px', width: '420px', maxWidth: '90%' }}>
              <h3 style={{ color: '#4caf50', marginTop: 0 }}>💳 {t('pay.title')}</h3>
              <div style={{ marginBottom: '1.2rem' }}>
                <label style={{ display: 'block', color: '#aaa', fontSize: '0.8rem', marginBottom: '0.4rem' }}>{t('pay.mpesaLabel')}</label>
                <input aria-label={t('pay.mpesaAria')} type="text" placeholder={t('pay.phonePlaceholder')} value={mpesaPhone} onChange={(e) => setMpesaPhone(e.target.value)} style={{ width: '100%', background: '#0a0b0e', border: '1px solid #333', color: '#fff', padding: '0.6rem', borderRadius: '4px' }} />
                <button onClick={handleMpesaPayment} style={{ marginTop: '0.6rem', width: '100%', background: '#1b5e20', color: '#fff', border: 'none', padding: '0.6rem', borderRadius: '4px', fontWeight: 'bold', cursor: 'pointer' }}>
                  📲 {t('pay.send')}
                </button>
              </div>
              <div style={{ borderTop: '1px solid #222533', paddingTop: '1rem', marginTop: '1rem' }}>
                <button onClick={handlePaystackPayment} style={{ width: '100%', background: '#00c3f7', color: '#000', border: 'none', padding: '0.6rem', borderRadius: '4px', fontWeight: 'bold', cursor: 'pointer' }}>
                  💳 {t('pay.card')}
                </button>
              </div>
              <div style={{ textAlign: 'right', marginTop: '1rem' }}>
                <button onClick={() => setShowPaymentModal(false)} style={{ background: 'transparent', color: '#aaa', border: '1px solid #444', padding: '0.4rem 0.8rem', borderRadius: '4px', cursor: 'pointer' }}>
                  {t('common.close')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 📜 MODAL 4: Payment Receipts & Audit History */}
        {showHistoryModal && (
          <div role="dialog" aria-modal="true" aria-label={t('receipts.dialog')} style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
            <div style={{ background: '#12131a', border: '1px solid #2196f3', padding: '1.5rem', borderRadius: '8px', width: '520px', maxWidth: '90%' }}>
              <h3 style={{ color: '#2196f3', marginTop: 0 }}>📜 {t('receipts.title')}</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem', maxHeight: '300px', overflowY: 'auto' }}>
                {paymentHistory.map((item) => (
                  <div key={item.id} style={{ background: '#0a0b0e', border: '1px solid #222533', padding: '0.8rem', borderRadius: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ color: '#fff', fontWeight: 'bold', fontSize: '0.85rem' }}>{item.id} — {item.amount}</div>
                      <div style={{ color: '#9aa1b3', fontSize: '0.75rem' }}>{t('receipts.via', { date: item.date, method: item.method })}</div>
                      <div style={{ color: '#8f95a3', fontSize: '0.7rem' }}>{t('receipts.ref', { ref: item.ref })}</div>
                    </div>
                    <span style={{ color: '#4caf50', background: 'rgba(76, 175, 80, 0.1)', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 'bold' }}>
                      {item.status === 'Completed' ? t('receipts.completed') : item.status}
                    </span>
                  </div>
                ))}
              </div>
              <div style={{ textAlign: 'right', marginTop: '1rem' }}>
                <button onClick={() => setShowHistoryModal(false)} style={{ background: 'transparent', color: '#aaa', border: '1px solid #444', padding: '0.4rem 0.8rem', borderRadius: '4px', cursor: 'pointer' }}>
                  {t('common.close')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 🎥 Patient Video Overlay */}
        {activeCallRoom && (
          <div role="dialog" aria-modal="true" aria-label={t('call.dialog')} style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.92)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', zIndex: 2000 }}>
            <div style={{ width: '90%', height: '85%', background: '#12131a', border: '1px solid #4caf50', borderRadius: '8px', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>

              <div style={{ padding: '0.8rem 1.2rem', background: '#0a0b0e', borderBottom: '1px solid #222533', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#4caf50', fontWeight: 'bold', fontSize: '0.9rem' }}>
                  {t('call.connected', { room: activeCallRoom })}
                </span>
                <button
                  onClick={() => setActiveCallRoom(null)}
                  style={{ background: '#c62828', color: '#fff', border: 'none', padding: '0.4rem 0.8rem', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}
                >
                  {t('call.leave')}
                </button>
              </div>

              <iframe
                src={`https://meet.jit.si/${activeCallRoom}#config.prejoinPageEnabled=false`}
                title={t('call.iframe')}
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
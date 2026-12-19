import React, { useState, useEffect, useRef } from 'react';
import styles from './PatientDashboard.module.css';
import API from '../../utils/api';
import { getMetricConfig, buildSeries } from '../../utils/vitalsMetrics';
import TextSizeControl from '../TextSizeControl/TextSizeControl';
import { notify } from '../../utils/notify';
import { useLanguage } from '../../i18n/LanguageContext';
import LanguageToggle from '../LanguageToggle/LanguageToggle';
import ThemeToggle from '../ThemeToggle/ThemeToggle';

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

// Turns 0797369845, +254 797 369845, 254797369845 or 797369845 into 254797369845.
const normalizeKenyanPhone = (raw) => {
  let digits = String(raw || '').replace(/\D/g, ''); 
  if (digits.startsWith('254')) {
    // already international
  } else if (digits.startsWith('0')) {
    digits = '254' + digits.slice(1);
  } else if (/^[71]\d{8}$/.test(digits)) {
    digits = '254' + digits;
  }
  return /^254[71]\d{8}$/.test(digits) ? digits : null;
};

const cx = (...classes) => classes.filter(Boolean).join(' ');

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

export default function PatientDashboard({ userEmail, userName, onSignOut }) {
  const { t, lang } = useLanguage();
  const locale = lang === 'sw' ? 'sw-KE' : undefined;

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

  // Uses the translation if it exists, otherwise the built-in English text
  // (stops raw keys like "careteam.heading" showing up on screen)
  const tt = (key, fallback, vars) => {
    const value = t(key, vars);
    return !value || value === key ? fallback : value;
  };

  const [isHighContrast, setIsHighContrast] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);

  const [mpesaPhone, setMpesaPhone] = useState('');
  const [selectedPlan, setSelectedPlan] = useState('single'); // 'single' or 'monthly'
  const [selectedSlot, setSelectedSlot] = useState('');
  const [activeCallRoom, setActiveCallRoom] = useState(null);

  const [chronicCondition, setChronicCondition] = useState('');
  const [tempCondition, setTempCondition] = useState(CHRONIC_CONDITIONS[0]);

  const [systolicBaseline, setSystolicBaseline] = useState('');
  const [diastolicBaseline, setDiastolicBaseline] = useState('');
  const [peakFlowBaseline, setPeakFlowBaseline] = useState('');
  const [spO2Baseline, setSpO2Baseline] = useState('');
  const [bloodGlucoseBaseline, setBloodGlucoseBaseline] = useState('');
  const [mealContextBaseline, setMealContextBaseline] = useState('');

  const [systolic, setSystolic] = useState('');
  const [diastolic, setDiastolic] = useState('');
  const [peakFlow, setPeakFlow] = useState('');
  const [spO2, setSpO2] = useState('');
  const [bloodGlucose, setBloodGlucose] = useState('');
  const [mealContext, setMealContext] = useState('Fasting');
  const [medicationTakenToday, setMedicationTakenToday] = useState(true);
  const [symptomNotes, setSymptomNotes] = useState('');

  const [telemetryHistory, setTelemetryHistory] = useState([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);

  const [carePlan, setCarePlan] = useState(null);
  const [carePlanLoaded, setCarePlanLoaded] = useState(false);
  // My Care Team: which doctor this patient is assigned to.
  // `unavailable` becomes true when the backend has no /care-team route (404),
  // and the card is hidden instead of showing errors.
  const [careTeam, setCareTeam] = useState({ loaded: false, doctor: null, unavailable: false });
  const [doctorOptions, setDoctorOptions] = useState([]);
  const [pickedDoctor, setPickedDoctor] = useState('');
  const careTeamRequested = useRef(false);

  const [prescriptions, setPrescriptions] = useState([]);
  const [adherenceLogs, setAdherenceLogs] = useState([]);

  const [payments, setPayments] = useState([]);
  const [paying, setPaying] = useState(false);

  const fetchPayments = async () => {
    try {
      const res = await API.get('/payments/mine');
      setPayments(res.data);
    } catch (err) {
      console.error('Payments fetch error:', err.response?.status, err.response?.data || err.message);
    }
  };

  useEffect(() => {
    fetchPayments();
    const interval = setInterval(fetchPayments, 15000);
    return () => clearInterval(interval);
  }, []);

  // Updated to send selectedPlan
  const recordPayment = async (method, reference) => {
    try {
      await API.post('/payments', {
        method, 
        reference,
        planType: selectedPlan, 
        description: selectedPlan === 'single' ? 'Single Consultation' : 'Monthly Premium Subscription',
      });
    } catch (err) {
      if (err.response?.status !== 409) {
        console.error('Could not save payment:', err.response?.status, err.response?.data || err.message);
        notify('⚠️ Payment went through but the receipt could not be saved. Please contact support with your reference.');
        return false;
      }
    }
    await fetchPayments();
    return true;
  };

  const [refillStatusMap, setRefillStatusMap] = useState({});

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

  const handleEmergencyAlert = async () => {
    if (!window.confirm(t('sos.confirm'))) return;
    try {
      await API.post('/alerts/sos');
      notify(t('sos.sent'));
    } catch (err) {
      notify(err.response?.data?.error ? `❌ ${err.response.data.error}` : t('sos.failed'));
    }
  };

  const handleRefillRequest = async (prescriptionId, medName, dosage) => {
    try {
      await API.post('/refills', { prescription: prescriptionId, medication: medName, dosage: dosage, quantity: 1 });
      setRefillStatusMap(prev => ({ ...prev, [prescriptionId]: 'Pending' }));
      notify(t('refill.sent', { med: medName }));
    } catch (err) {
      notify(err.response?.data?.error ? `❌ ${err.response.data.error}` : t('refill.failed'));
    }
  };

  useEffect(() => {
    const fetchPrescriptions = async () => {
      try {
        const res = await API.get('/prescriptions/mine');
        setPrescriptions(res.data.map(rx => ({ id: rx._id, name: rx.name, dosage: rx.dosage, freq: rx.frequency, status: 'Active' })));
      } catch (err) {}
    };
    fetchPrescriptions();
    const interval = setInterval(fetchPrescriptions, 10000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const fetchAdherence = async () => {
      try {
        const res = await API.get('/adherence/mine');
        setAdherenceLogs(res.data);
      } catch (err) {}
    };
    fetchAdherence();
    const interval = setInterval(fetchAdherence, 5000);
    return () => clearInterval(interval);
  }, []);

  const toggleMedication = async (logId) => {
    setAdherenceLogs(prev => prev.map(log => (log._id === logId ? { ...log, status: 'Taken', takenAt: new Date().toISOString() } : log)));
    try {
      await API.post(`/adherence/${logId}/taken`);
    } catch (err) {
      notify(t('doses.failed'));
      setAdherenceLogs(prev => prev.map(log => (log._id === logId ? { ...log, status: 'Pending', takenAt: null } : log)));
    }
  };

  useEffect(() => {
    const pollMyRefills = async () => {
      try {
        const res = await API.get('/refills/mine');
        setRefillStatusMap(prev => {
          const updated = { ...prev };
          prescriptions.forEach(rx => {
            const latest = res.data.find(r => r.medication.toLowerCase() === rx.name.toLowerCase());
            if (latest) updated[rx.id] = latest.status;
          });
          return updated;
        });
      } catch (err) {}
    };
    pollMyRefills();
    const interval = setInterval(pollMyRefills, 3000);
    return () => clearInterval(interval);
  }, [prescriptions]);

  const fetchHistory = async () => {
    try {
      const res = await API.get('/telemetry/mine');
      setTelemetryHistory(res.data);

      const latestWith = (key) => res.data.find(r => r[key] !== null && r[key] !== undefined && r[key] !== '');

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

      const withCondition = res.data.find(r => r.condition);
      if (withCondition) setChronicCondition(withCondition.condition);
    } catch (err) {} finally {
      setHistoryLoaded(true);
    }
  };

  useEffect(() => {
    fetchHistory();
    const interval = setInterval(fetchHistory, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const fetchCarePlan = async () => {
      try {
        const res = await API.get('/careplans/mine');
        setCarePlan(res.data || null);
      } catch (err) {} finally {
        setCarePlanLoaded(true);
      }
    };
    fetchCarePlan();
    const interval = setInterval(fetchCarePlan, 15000);
    return () => clearInterval(interval);
  }, []);

  // Loads the assigned doctor. If there is none, also loads the list to pick from.
  // A 404 means the backend has no /care-team route, so the card is hidden.
  const loadCareTeam = async () => {
    try {
      const res = await API.get('/care-team/mine');
      const doctor = res.data?.doctor || null;
      setCareTeam({ loaded: true, doctor, unavailable: false });
      if (!doctor) {
        try {
          const list = await API.get('/auth/doctors');
          setDoctorOptions(Array.isArray(list.data) ? list.data : (list.data?.doctors || []));
        } catch (listErr) {
          setDoctorOptions([]);
        }
      }
    } catch (err) {
      setCareTeam({ loaded: true, doctor: null, unavailable: err.response?.status === 404 });
    }
  };

  // Only asks once (also avoids the double request React dev mode makes)
  useEffect(() => {
    if (careTeamRequested.current) return;
    careTeamRequested.current = true;
    loadCareTeam();
  }, []);

  const handleChooseDoctor = async () => {
    if (!pickedDoctor) return;
    try {
      const res = await API.post('/care-team/select', { doctorId: pickedDoctor });
      setCareTeam({ loaded: true, doctor: res.data.doctor, unavailable: false });
      notify(tt('careteam.chosen', `Your doctor is now ${res.data.doctor.name}.`, { name: res.data.doctor.name }));
      fetchHistory(); // earlier readings are now forwarded to this doctor
    } catch (err) {
      notify(err.response?.data?.error ? `❌ ${err.response.data.error}` : tt('careteam.failed', 'Could not assign that doctor. Please try again.'));
    }
  };

  const handleOpenSettings = () => {
    setTempCondition(CHRONIC_CONDITIONS.includes(chronicCondition) ? chronicCondition : CHRONIC_CONDITIONS[0]);
    setSystolic(''); setDiastolic(''); setPeakFlow(''); setSpO2(''); setBloodGlucose(''); setMealContext('Fasting'); setMedicationTakenToday(true); setSymptomNotes('');
    setShowModal(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const isResp = tempCondition === 'Asthma' || tempCondition === 'COPD';
    const isDiab = tempCondition.includes('Diabetes');

    if (isResp && (!peakFlow || !spO2)) return notify(t('vitals.errPeak'));
    if (isDiab && !bloodGlucose) return notify(t('vitals.errGlucose'));
    if (!isResp && !isDiab && (!systolic || !diastolic)) return notify(t('vitals.errBP'));

    let summaryMsg = t('vitals.summary', { condition: conditionLabel(tempCondition) });
    if (isResp) summaryMsg += t('vitals.sumResp', { pf: peakFlow, sp: spO2 });
    else if (isDiab) summaryMsg += t('vitals.sumDiab', { bg: bloodGlucose, meal: mealLabel(mealContext) });
    else summaryMsg += t('vitals.sumBP', { sys: systolic, dia: diastolic });

    if (symptomNotes) summaryMsg += t('vitals.sumNotes', { notes: symptomNotes });
    summaryMsg += t('vitals.sumAdherence', { status: medicationTakenToday ? t('vitals.taken') : t('vitals.missed') });

    const telemetryPayload = {
      metricType: isResp ? 'respiratory' : isDiab ? 'blood_glucose' : 'blood_pressure',
      condition: tempCondition,
      symptomNotes,
      medicationTaken: medicationTakenToday,
      hasSos: false,
      unit: isResp ? 'L/min' : isDiab ? 'mmol/L' : 'mmHg',
    };

    if (isResp) { telemetryPayload.peakFlow = Number(peakFlow); telemetryPayload.spO2 = Number(spO2); }
    else if (isDiab) { telemetryPayload.bloodGlucose = Number(bloodGlucose); telemetryPayload.mealContext = mealContext; }
    else { telemetryPayload.systolic = Number(systolic); telemetryPayload.diastolic = Number(diastolic); }

    try {
      await API.post('/telemetry', telemetryPayload);
      setChronicCondition(tempCondition);
      await fetchHistory();
      notify(summaryMsg);
      setShowModal(false);
    } catch (err) {
      notify(err.response?.data?.error ? `❌ ${err.response.data.error}` : t('vitals.saveFailed'));
    }
  };

  const handleBookAppointment = (e) => {
    e.preventDefault();
    if (!selectedSlot) return;
    setShowScheduleModal(false);
    setActiveCallRoom(`AfyaLink-Consultation-${displayName.replace(/\s+/g, '')}`);
  };

  // Updated to accept dynamic amounts via plan
  const handleMpesaPayment = async () => {
    if (!mpesaPhone) return notify(t('pay.needPhone'));

    const phone = normalizeKenyanPhone(mpesaPhone);
    if (!phone) {
      return notify('❌ Enter a valid Safaricom number, e.g. 0712 345 678 or +254 712 345 678');
    }

    if (paying) return;
    setPaying(true);

    const amountToPay = selectedPlan === 'single' ? 500 : 1000;

    try {
      const response = await fetch('http://localhost:5000/api/mpesa/stk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, amount: amountToPay }), // Pass dynamic amount
      });
      const data = await response.json().catch(() => ({}));

      if (response.ok) {
        const reference = data.CheckoutRequestID || `STK${Math.random().toString(36).substring(2, 9).toUpperCase()}`;
        await recordPayment('M-Pesa', reference);
        notify(t('pay.stkSent'));
        setShowPaymentModal(false);
      } else {
        notify(t('pay.gatewayError', { error: data.error || t('pay.checkLogs') }));
      }
    } catch (err) {
      notify(t('pay.networkError'));
    } finally {
      setPaying(false);
    }
  };

  // Updated to accept dynamic amounts via plan
  const handlePaystackPayment = async () => {
    if (paying) return;
    setPaying(true);

    const amountToPay = selectedPlan === 'single' ? 500 : 1000;

    try {
      const res = await fetch('http://localhost:5000/api/paystack/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: userEmail || 'patient@example.com', amount: amountToPay }),
      });
      const data = await res.json();

      if (!res.ok || !data.status || !data.data || !data.data.access_code) {
        setPaying(false);
        return notify(t('pay.paystackFail', { reason: data.message ? t('pay.reason', { message: data.message }) : '' }));
      }

      if (!window.PaystackPop) {
        const script = document.createElement('script');
        script.src = 'https://js.paystack.co/v2/inline.js';
        script.onload = () => triggerPopup(data.data.access_code);
        script.onerror = () => { setPaying(false); notify(t('pay.paystackConnect')); };
        document.body.appendChild(script);
      } else {
        triggerPopup(data.data.access_code);
      }
    } catch (err) {
      setPaying(false);
      notify(t('pay.paystackConnect'));
    }
  };

  const triggerPopup = (accessCode) => {
    new window.PaystackPop().checkout({
      accessCode,
      onSuccess: async (transaction) => {
        try {
          await recordPayment('Paystack', transaction.reference);
          notify(t('pay.success', { ref: transaction.reference }));
          setShowPaymentModal(false);
        } finally {
          setPaying(false);
        }
      },
      onCancel: () => {
        setPaying(false);
        notify(t('pay.cancelled'));
      },
    });
  };

  const isRespiratoryActive = chronicCondition === 'Asthma' || chronicCondition === 'COPD';
  const isDiabetesActive = chronicCondition.includes('Diabetes');

  const hasVal = (v) => v !== '' && v !== null && v !== undefined;

  const systolicHigh = hasVal(systolicBaseline) && Number(systolicBaseline) > 140;
  const spO2Low = hasVal(spO2Baseline) && Number(spO2Baseline) < 92;
  const glucoseHigh = hasVal(bloodGlucoseBaseline) && Number(bloodGlucoseBaseline) > 10;

  const noReading = <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>● {t('baseline.noReading')}</span>;

  const metricCfg = getMetricConfig(chronicCondition);
  const metricLabel = t(`metric.${metricCfg.key}`);
  const chartSeries = buildSeries(telemetryHistory, metricCfg, 7, locale);

  const doctorFallbackLabel = tt('login.doctorFallback', 'Doctor');

  return (
    <div lang={lang} className={`${styles.pageWrapper} ${isHighContrast ? styles.highContrastTheme : ''}`}>
      <div className={styles.dashboardContainer}>

        <header className={styles.headerBlock} style={{ flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 className={styles.title}>AfyaLink CCMS</h1>
            <p className={styles.subtitle}>{t('header.subtitle')}</p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <ThemeToggle />
            <div className={styles.controlsGroup}>
              <LanguageToggle />
              <TextSizeControl />
            </div>
            <button className={styles.contrastBadge} onClick={() => setIsHighContrast(!isHighContrast)}>
              {isHighContrast ? t('header.contrastOn') : t('header.contrastOff')}
            </button>
            <button
              onClick={handleEmergencyAlert}
              aria-label={t('sos.aria')}
              className={cx(styles.btn, styles.btnSos, styles.btnSm)}
            >
              🚨 {t('sos.button')}
            </button>
          </div>
        </header>

        <div className={styles.userRow}>
          <div className={styles.profileMeta}>
            <div className={styles.avatar}>{userInitials}</div>
            <div>
              <div className={styles.profileName} style={{ textTransform: 'capitalize' }}>
                {displayName}
              </div>
              <div className={styles.profileId}>
                {userEmail} | <span className={styles.conditionHighlight}>📋 {chronicCondition ? conditionLabel(chronicCondition) : t('profile.noCondition')}</span>
                {!careTeam.unavailable && (
                  <>
                    {' '}| <span className={styles.conditionHighlight}>👨‍⚕️ {careTeam.loaded ? (careTeam.doctor ? careTeam.doctor.name : tt('careteam.noneShort', 'No doctor yet')) : '…'}</span>
                  </>
                )}
              </div>
            </div>
          </div>
          <button className={styles.logoutBtn} onClick={onSignOut}>{t('common.signOut')}</button>
        </div>

        <div className={styles.dashboardGrid}>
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

            <div className={styles.metricCard} style={{ marginTop: '1rem' }}>
              <span className={styles.cardLabel} style={{ color: 'var(--accent-cyan)' }}>⏰ {t('doses.heading')}</span>
              <div style={{ marginTop: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {adherenceLogs.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.78rem', margin: 0 }}>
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
                      <div key={log._id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--row-bg)', padding: '0.5rem', borderRadius: '4px' }}>
                        <div style={{ fontSize: '0.82rem' }}>
                          <div style={{
                            color: taken ? 'var(--ok)' : missed ? 'var(--danger-text)' : 'var(--text-main)',
                            textDecoration: taken ? 'line-through' : 'none',
                            fontWeight: 'bold'
                          }}>
                            {label}
                          </div>
                          <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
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

          <div>
            <div className={styles.chartContainer}>
              <h3 className={styles.sectionHeading}>{t('chart.heading', { label: metricLabel, unit: metricCfg.unit })}</h3>

              {chartSeries.length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: '1rem 0' }}>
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

            <div className={styles.chartContainer} style={{ marginTop: '1rem', padding: '1rem' }}>
              <h3 className={styles.sectionHeading} style={{ color: 'var(--accent-cyan)', marginBottom: '0.5rem' }}>👨‍⚕️ {t('careplan.heading')}</h3>
              {carePlan ? (
                <>
                  <p style={{ color: 'var(--text-body)', fontSize: '0.85rem', lineHeight: '1.4', margin: 0, whiteSpace: 'pre-wrap' }}>
                    {carePlan.content}
                  </p>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.6rem', textAlign: 'right' }}>
                    {t('careplan.updatedBy', { doctor: carePlan.doctor?.name || t('careplan.yourDoctor'), date: new Date(carePlan.updatedAt).toLocaleString(locale) })}
                  </div>
                </>
              ) : (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: 0 }}>
                  {carePlanLoaded
                    ? t('careplan.none')
                    : t('careplan.loading')}
                </p>
              )}
            </div>

            {/* 👨‍⚕️ My Care Team (hidden when the backend has no /care-team route) */}
            {!careTeam.unavailable && (
              <div className={styles.chartContainer} style={{ marginTop: '1rem', padding: '1rem' }} role="region" aria-label={tt('careteam.heading', 'My Care Team')}>
                <h3 className={styles.sectionHeading} style={{ color: 'var(--accent-cyan)', marginBottom: '0.5rem' }}>👨‍⚕️ {tt('careteam.heading', 'My Care Team')}</h3>
                {!careTeam.loaded ? (
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: 0 }}>{tt('careteam.loading', 'Loading your care team…')}</p>
                ) : careTeam.doctor ? (
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
                      <div className={styles.avatar} aria-hidden="true">{getInitials(careTeam.doctor.name, '')}</div>
                      <div>
                        <div style={{ color: 'var(--text-main)', fontWeight: 'bold', fontSize: '1.05rem' }}>{careTeam.doctor.name}</div>
                        <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>{careTeam.doctor.specialty || doctorFallbackLabel}</div>
                      </div>
                    </div>
                    <p style={{ color: 'var(--text-body)', fontSize: '0.8rem', margin: '0.7rem 0 0 0' }}>{tt('careteam.reviews', 'Your doctor reviews the readings you log.')}</p>
                  </>
                ) : (
                  <>
                    <p style={{ color: 'var(--warn-text)', fontSize: '0.85rem', fontWeight: 'bold', margin: '0 0 0.7rem 0' }}>{tt('careteam.none', 'You have not chosen a doctor yet.')}</p>
                    <label htmlFor="pickDoctor" style={fieldLabelStyle}>{tt('careteam.choose', 'Choose your doctor')}</label>
                    <select id="pickDoctor" value={pickedDoctor} onChange={(e) => setPickedDoctor(e.target.value)} style={fieldStyle}>
                      <option value="">-- {tt('careteam.choose', 'Choose your doctor')} --</option>
                      {doctorOptions.map((doc) => (
                        <option key={doc._id} value={doc._id}>
                          {doc.name} ({doc.specialty || doctorFallbackLabel})
                        </option>
                      ))}
                    </select>
                    {doctorOptions.length === 0 && (
                      <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', margin: '0.4rem 0 0 0' }}>
                        {tt('careteam.noDoctors', 'No doctors are available to choose yet.')}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={handleChooseDoctor}
                      disabled={!pickedDoctor}
                      className={cx(styles.btn, styles.btnBlue, styles.btnSm)}
                      style={{ marginTop: '0.6rem' }}
                    >
                      {tt('careteam.confirm', 'Confirm doctor')}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        <div style={{ marginTop: '1.5rem', background: 'var(--panel)', backdropFilter: 'var(--panel-blur)', boxShadow: 'var(--panel-shadow)', border: '1px solid var(--panel-border)', padding: '1rem', borderRadius: '8px' }}>
          <h3 className={styles.sectionHeading} style={{ marginBottom: '0.8rem' }}>💊 {t('rx.heading')}</h3>
          {prescriptions.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>{t('rx.empty')}</p>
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
                  refillStatus === 'Pending' ? 'var(--pending)' :
                  refillStatus === 'Approved' ? 'var(--ok)' :
                  refillStatus === 'Declined' ? 'var(--danger-text)' :
                  (item.status === 'Active' ? 'var(--ok)' : 'var(--pending)');

                const buttonLabel =
                  refillStatus === 'Pending' ? t('rx.btnRequested') :
                  refillStatus === 'Approved' ? t('rx.btnApproved') :
                  refillStatus === 'Declined' ? t('rx.btnAgain') :
                  t('rx.btnRequest');

                const buttonDisabled = refillStatus === 'Pending' || refillStatus === 'Approved';

                return (
                  <div key={item.id} style={{ background: 'var(--inner-bg)', border: '1px solid var(--inner-border)', padding: '0.8rem', borderRadius: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <div>
                      <div style={{ color: 'var(--text-main)', fontWeight: 'bold' }}>{item.name} ({item.dosage})</div>
                      <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>{item.freq}</div>
                      <div style={{ color: statusColor, fontSize: '0.72rem', fontWeight: 'bold', marginTop: '0.2rem' }}>
                        ● {statusLabel}
                      </div>
                    </div>
                    <button
                      onClick={() => handleRefillRequest(item.id, item.name, item.dosage)}
                      disabled={buttonDisabled}
                      className={cx(styles.btn, styles.btnBlue, styles.btnSm)}
                    >
                      {buttonLabel}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div style={{ marginTop: '1.2rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.8rem' }}>
          <button onClick={handleOpenSettings} className={cx(styles.btn, styles.btnBlue, styles.btnLg)}>
            [+] {t('toolbar.log')}
          </button>

          <button onClick={() => setShowScheduleModal(true)} className={cx(styles.btn, styles.btnSoft, styles.btnLg)}>
            [📅] {t('toolbar.schedule')}
          </button>

          <button onClick={() => setShowPaymentModal(true)} className={cx(styles.btn, styles.btnLight, styles.btnLg)}>
            💳 {t('toolbar.pay')}
          </button>

          <button onClick={() => { fetchPayments(); setShowHistoryModal(true); }} className={cx(styles.btn, styles.btnOutline, styles.btnLg)}>
            📜 {t('toolbar.receipts')}
          </button>
        </div>

        {showModal && (
          <div role="dialog" aria-modal="true" aria-label={t('vitals.dialog')} style={overlayStyle}>
            <div style={modalCardStyle('var(--brand-link)', '440px', { maxHeight: '90vh', overflowY: 'auto' })}>
              <h3 style={{ color: 'var(--brand-link)', marginTop: 0 }}>🩺 {t('vitals.title')}</h3>
              <form onSubmit={handleSaveProfile}>

                <div style={{ marginBottom: '1rem' }}>
                  <label style={fieldLabelStyle}>{t('vitals.condition')}</label>
                  <select aria-label={t('vitals.conditionAria')} value={tempCondition} onChange={(e) => setTempCondition(e.target.value)} style={fieldStyle}>
                    {CHRONIC_CONDITIONS.map((cond, idx) => (
                      <option key={idx} value={cond}>{conditionLabel(cond)}</option>
                    ))}
                  </select>
                </div>

                {(tempCondition === 'Asthma' || tempCondition === 'COPD') ? (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem', marginBottom: '1rem' }}>
                    <div>
                      <label style={fieldLabelStyle}>{t('vitals.peakFlow')}</label>
                      <input aria-label={t('vitals.peakFlowAria')} type="number" placeholder="450" value={peakFlow} onChange={(e) => setPeakFlow(e.target.value)} style={fieldStyle} />
                    </div>
                    <div>
                      <label style={fieldLabelStyle}>{t('vitals.spO2')}</label>
                      <input aria-label={t('vitals.spO2Aria')} type="number" placeholder="98" value={spO2} onChange={(e) => setSpO2(e.target.value)} style={fieldStyle} />
                    </div>
                  </div>
                ) : tempCondition.includes('Diabetes') ? (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem', marginBottom: '1rem' }}>
                    <div>
                      <label style={fieldLabelStyle}>{t('vitals.glucose')}</label>
                      <input aria-label={t('vitals.glucoseAria')} type="number" step="0.1" placeholder="5.6" value={bloodGlucose} onChange={(e) => setBloodGlucose(e.target.value)} style={fieldStyle} />
                    </div>
                    <div>
                      <label style={fieldLabelStyle}>{t('baseline.mealContext')}</label>
                      <select aria-label={t('vitals.mealAria')} value={mealContext} onChange={(e) => setMealContext(e.target.value)} style={fieldStyle}>
                        <option value="Fasting">{t('meal.Fasting')}</option>
                        <option value="Post-Meal (2 hrs)">{t('meal.Post-Meal (2 hrs)')}</option>
                        <option value="Random">{t('meal.Random')}</option>
                      </select>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem', marginBottom: '1rem' }}>
                    <div>
                      <label style={fieldLabelStyle}>{t('vitals.systolic')}</label>
                      <input aria-label={t('vitals.systolicAria')} type="number" placeholder="120" value={systolic} onChange={(e) => setSystolic(e.target.value)} style={fieldStyle} />
                    </div>
                    <div>
                      <label style={fieldLabelStyle}>{t('vitals.diastolic')}</label>
                      <input aria-label={t('vitals.diastolicAria')} type="number" placeholder="80" value={diastolic} onChange={(e) => setDiastolic(e.target.value)} style={fieldStyle} />
                    </div>
                  </div>
                )}

                <div style={{ marginBottom: '1rem', background: 'var(--row-bg)', padding: '0.6rem', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <label htmlFor="modalMedCheck" style={{ color: 'var(--text-main)', fontSize: '0.8rem', cursor: 'pointer' }}>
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

                <div style={{ marginBottom: '1.2rem' }}>
                  <label style={fieldLabelStyle}>{t('vitals.notes')}</label>
                  <textarea
                    rows="2"
                    aria-label={t('vitals.notesAria')}
                    placeholder={t('vitals.notesPlaceholder')}
                    value={symptomNotes}
                    onChange={(e) => setSymptomNotes(e.target.value)}
                    style={{ ...fieldStyle, resize: 'vertical' }}
                  />
                </div>

                <div style={{ display: 'flex', gap: '0.8rem', justifyContent: 'flex-end' }}>
                  <button type="submit" className={cx(styles.btn, styles.btnBlue)}>
                    {t('vitals.save')}
                  </button>
                  <button type="button" onClick={() => setShowModal(false)} className={cx(styles.btn, styles.btnCancel)}>
                    {t('common.cancel')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

     {showScheduleModal && (
  <div role="dialog" aria-modal="true" aria-label={t('schedule.dialog')} style={overlayStyle}>
    <div style={modalCardStyle('var(--brand-link)', '400px')}>
      <h3 style={{ color: 'var(--brand-link)', marginTop: 0 }}>📅 {t('schedule.title')}</h3>
      <form onSubmit={handleBookAppointment}>
        <div style={{ marginBottom: '1rem' }}>
          <label style={fieldLabelStyle}>{t('schedule.select')}</label>
          <select
            aria-label={t('schedule.aria')}
            value={selectedSlot}
            onChange={(e) => setSelectedSlot(e.target.value)}
            required
            style={fieldStyle}
          >
            <option value="">{t('schedule.choose')}</option>

            <optgroup label="Today">
              <option value="Today at 8:00 AM (EAT)">Today at 8:00 AM (EAT)</option>
              <option value="Today at 9:00 AM (EAT)">Today at 9:00 AM (EAT)</option>
              <option value="Today at 10:00 AM (EAT)">Today at 10:00 AM (EAT)</option>
              <option value="Today at 11:00 AM (EAT)">Today at 11:00 AM (EAT)</option>
              <option value="Today at 12:00 PM (EAT)">Today at 12:00 PM (EAT)</option>
              <option value="Today at 2:00 PM (EAT)">{t('schedule.today')}</option>
              <option value="Today at 3:00 PM (EAT)">Today at 3:00 PM (EAT)</option>
              <option value="Today at 4:00 PM (EAT)">Today at 4:00 PM (EAT)</option>
              <option value="Today at 5:00 PM (EAT)">Today at 5:00 PM (EAT)</option>
            </optgroup>

            <optgroup label="Tomorrow">
              <option value="Tomorrow at 8:00 AM (EAT)">Tomorrow at 8:00 AM (EAT)</option>
              <option value="Tomorrow at 9:00 AM (EAT)">Tomorrow at 9:00 AM (EAT)</option>
              <option value="Tomorrow at 10:00 AM (EAT)">{t('schedule.tomorrow')}</option>
              <option value="Tomorrow at 11:00 AM (EAT)">Tomorrow at 11:00 AM (EAT)</option>
              <option value="Tomorrow at 12:00 PM (EAT)">Tomorrow at 12:00 PM (EAT)</option>
              <option value="Tomorrow at 2:00 PM (EAT)">Tomorrow at 2:00 PM (EAT)</option>
              <option value="Tomorrow at 3:00 PM (EAT)">Tomorrow at 3:00 PM (EAT)</option>
              <option value="Tomorrow at 4:00 PM (EAT)">Tomorrow at 4:00 PM (EAT)</option>
              <option value="Tomorrow at 5:00 PM (EAT)">Tomorrow at 5:00 PM (EAT)</option>
            </optgroup>

            <optgroup label="In 2 Days">
              <option value="In 2 days at 9:00 AM (EAT)">In 2 days at 9:00 AM (EAT)</option>
              <option value="In 2 days at 10:00 AM (EAT)">In 2 days at 10:00 AM (EAT)</option>
              <option value="In 2 days at 11:00 AM (EAT)">In 2 days at 11:00 AM (EAT)</option>
              <option value="In 2 days at 2:00 PM (EAT)">In 2 days at 2:00 PM (EAT)</option>
              <option value="In 2 days at 3:00 PM (EAT)">In 2 days at 3:00 PM (EAT)</option>
              <option value="In 2 days at 4:00 PM (EAT)">In 2 days at 4:00 PM (EAT)</option>
            </optgroup>

            <optgroup label="In 3 Days">
              <option value="In 3 days at 9:00 AM (EAT)">In 3 days at 9:00 AM (EAT)</option>
              <option value="In 3 days at 10:00 AM (EAT)">In 3 days at 10:00 AM (EAT)</option>
              <option value="In 3 days at 11:00 AM (EAT)">In 3 days at 11:00 AM (EAT)</option>
              <option value="In 3 days at 2:00 PM (EAT)">In 3 days at 2:00 PM (EAT)</option>
              <option value="In 3 days at 3:00 PM (EAT)">In 3 days at 3:00 PM (EAT)</option>
              <option value="In 3 days at 4:00 PM (EAT)">In 3 days at 4:00 PM (EAT)</option>
            </optgroup>

            <optgroup label="This Weekend">
              <option value="Saturday at 9:00 AM (EAT)">Saturday at 9:00 AM (EAT)</option>
              <option value="Saturday at 10:00 AM (EAT)">Saturday at 10:00 AM (EAT)</option>
              <option value="Saturday at 11:00 AM (EAT)">Saturday at 11:00 AM (EAT)</option>
              <option value="Saturday at 2:00 PM (EAT)">Saturday at 2:00 PM (EAT)</option>
              <option value="Saturday at 3:00 PM (EAT)">Saturday at 3:00 PM (EAT)</option>
              <option value="Sunday at 10:00 AM (EAT)">Sunday at 10:00 AM (EAT)</option>
              <option value="Sunday at 11:00 AM (EAT)">Sunday at 11:00 AM (EAT)</option>
              <option value="Sunday at 2:00 PM (EAT)">Sunday at 2:00 PM (EAT)</option>
            </optgroup>
          </select>
        </div>
        <div style={{ display: 'flex', gap: '0.8rem', justifyContent: 'flex-end' }}>
          <button type="submit" className={cx(styles.btn, styles.btnBlue)}>
            {t('schedule.connect')}
          </button>
          <button
            type="button"
            onClick={() => setShowScheduleModal(false)}
            className={cx(styles.btn, styles.btnCancel)}
          >
            {t('common.cancel')}
          </button>
        </div>
      </form>
    </div>
  </div>
)}

        {/* 💳 MODAL 3: Pay Consultation Fee Gateway (UPDATED FOR PLANS) */}
        {showPaymentModal && (
          <div role="dialog" aria-modal="true" aria-label={t('pay.dialog')} style={overlayStyle}>
            <div style={modalCardStyle('var(--ok)', '480px')}>
              <h3 style={{ color: 'var(--ok)', marginTop: 0 }}>💳 Pay for Care</h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Select a plan to continue.</p>

              {/* PLAN SELECTION CARDS */}
              <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.2rem' }}>
                <div 
                  onClick={() => setSelectedPlan('single')}
                  style={{
                    flex: 1, padding: '1rem', borderRadius: '8px', cursor: 'pointer',
                    border: selectedPlan === 'single' ? '2px solid var(--ok)' : '1px solid var(--inner-border)',
                    background: selectedPlan === 'single' ? 'var(--inner-bg)' : 'transparent'
                  }}
                >
                  <div style={{ fontWeight: 'bold', color: 'var(--text-main)' }}>Single Consult</div>
                  <div style={{ fontSize: '1.5rem', color: 'var(--ok)', fontWeight: 'bold' }}>KES 500</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>Valid for 1 consultation</div>
                </div>

                <div 
                  onClick={() => setSelectedPlan('monthly')}
                  style={{
                    flex: 1, padding: '1rem', borderRadius: '8px', cursor: 'pointer',
                    border: selectedPlan === 'monthly' ? '2px solid var(--ok)' : '1px solid var(--inner-border)',
                    background: selectedPlan === 'monthly' ? 'var(--inner-bg)' : 'transparent'
                  }}
                >
                  <div style={{ fontWeight: 'bold', color: 'var(--text-main)' }}>Monthly Premium</div>
                  <div style={{ fontSize: '1.5rem', color: 'var(--ok)', fontWeight: 'bold' }}>KES 1,000</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>Unlimited tracking + 2 consults</div>
                </div>
              </div>

              <div style={{ marginBottom: '1.2rem' }}>
                <label style={fieldLabelStyle}>{t('pay.mpesaLabel')}</label>
                <input aria-label={t('pay.mpesaAria')} type="text" inputMode="tel" placeholder={t('pay.phonePlaceholder')} value={mpesaPhone} onChange={(e) => setMpesaPhone(e.target.value)} style={fieldStyle} />
                <button onClick={handleMpesaPayment} disabled={paying} className={cx(styles.btn, styles.btnGreen, styles.btnFull)} style={{ marginTop: '0.6rem' }}>
                  📲 {paying ? 'Sending...' : `Send M-Pesa STK Push (KES ${selectedPlan === 'single' ? '500' : '1,000'})`}
                </button>
              </div>
              
              <div style={{ borderTop: '1px solid var(--inner-border)', paddingTop: '1rem', marginTop: '1rem' }}>
                <button onClick={handlePaystackPayment} disabled={paying} className={cx(styles.btn, styles.btnCyan, styles.btnFull)}>
                  💳 {t('pay.card')}
                </button>
              </div>
              <div style={{ textAlign: 'right', marginTop: '1rem' }}>
                <button onClick={() => setShowPaymentModal(false)} className={cx(styles.btn, styles.btnCancel, styles.btnSm)}>
                  {t('common.close')}
                </button>
              </div>
            </div>
          </div>
        )}

        {showHistoryModal && (
          <div role="dialog" aria-modal="true" aria-label={t('receipts.dialog')} style={overlayStyle}>
            <div style={modalCardStyle('var(--brand-link)', '520px')}>
              <h3 style={{ color: 'var(--brand-link)', marginTop: 0 }}>📜 {t('receipts.title')}</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem', maxHeight: '300px', overflowY: 'auto' }}>
                {payments.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: 0 }}>{tt('receipts.empty', 'No payments yet.')}</p>
                ) : (
                  payments.map((item) => {
                    const paidDate = new Date(item.paidAt || item.createdAt).toLocaleString(locale);
                    const shortId = `PAY-${String(item._id).slice(-6).toUpperCase()}`;
                    const statusColor =
                      item.status === 'Completed' ? 'var(--ok)' :
                      item.status === 'Failed' ? 'var(--danger-text)' :
                      'var(--pending)';

                    return (
                      <div key={item._id} style={{ background: 'var(--inner-bg)', border: '1px solid var(--inner-border)', padding: '0.8rem', borderRadius: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                        <div>
                          <div style={{ color: 'var(--text-main)', fontWeight: 'bold', fontSize: '0.85rem' }}>
                            {shortId} — {item.currency || 'KES'} {Number(item.amount).toLocaleString()}
                          </div>
                          <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>{t('receipts.via', { date: paidDate, method: item.method })}</div>
                          <div style={{ color: 'var(--text-subtle)', fontSize: '0.7rem', wordBreak: 'break-all' }}>{t('receipts.ref', { ref: item.reference })}</div>
                        </div>
                        <span style={{ color: statusColor, background: item.status === 'Completed' ? 'var(--ok-bg)' : 'var(--row-bg)', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                          {item.status === 'Completed' ? t('receipts.completed') : item.status}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
              <div style={{ textAlign: 'right', marginTop: '1rem' }}>
                <button onClick={() => setShowHistoryModal(false)} className={cx(styles.btn, styles.btnCancel, styles.btnSm)}>
                  {t('common.close')}
                </button>
              </div>
            </div>
          </div>
        )}

        {activeCallRoom && (
          <div role="dialog" aria-modal="true" aria-label={t('call.dialog')} style={{ ...overlayStyle, background: 'var(--overlay-strong)', flexDirection: 'column', zIndex: 2000 }}>
            <div style={{ width: '90%', height: '85%', background: 'var(--modal-bg)', border: '1px solid var(--ok)', borderRadius: '8px', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>

              <div style={{ padding: '0.8rem 1.2rem', background: 'var(--inner-bg)', borderBottom: '1px solid var(--inner-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: 'var(--ok)', fontWeight: 'bold', fontSize: '0.9rem' }}>
                  {t('call.connected', { room: activeCallRoom })}
                </span>
                <button onClick={() => setActiveCallRoom(null)} className={cx(styles.btn, styles.btnRed, styles.btnSm)}>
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
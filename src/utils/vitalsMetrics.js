// Shared by PatientDashboard and DoctorDashboard so both charts agree on
// which metric is plotted for a condition and what counts as abnormal.
// Thresholds mirror the spike rules already used on the doctor dashboard
// (systolic > 140, blood glucose > 10.0, SpO2 < 92).

export const getMetricConfig = (condition = '') => {
  if (condition === 'Asthma' || condition === 'COPD') {
    return {
      key: 'spO2',
      label: 'SpO2 Saturation',
      unit: '%',
      threshold: 92,
      direction: 'below',
      scaleMax: 100,
      thresholdText: 'Clinical Threshold Boundary: below 92% SpO2',
    };
  }

  if (condition.includes('Diabetes')) {
    return {
      key: 'bloodGlucose',
      label: 'Blood Glucose',
      unit: 'mmol/L',
      threshold: 10,
      direction: 'above',
      scaleMax: 20,
      thresholdText: 'Clinical Threshold Boundary: above 10.0 mmol/L',
    };
  }

  // Default: blood-pressure conditions (hypertension, CKD, heart failure, etc.)
  return {
    key: 'systolic',
    label: 'Systolic',
    unit: 'mmHg',
    threshold: 140,
    direction: 'above',
    scaleMax: 190,
    thresholdText: 'Clinical Threshold Boundary: 140 mmHg',
  };
};

export const isAbnormal = (value, cfg) =>
  cfg.direction === 'below' ? value < cfg.threshold : value > cfg.threshold;

const hasValue = (v) => v !== null && v !== undefined && v !== '';

// Turns raw telemetry records (any order) into the last `limit` readings of
// the configured metric, oldest -> newest, ready to render as bars/rows.
export const buildSeries = (records, cfg, limit = 7, locale) => {
  const withValue = records.filter((r) => hasValue(r[cfg.key]));

  const sorted = [...withValue].sort(
    (a, b) => new Date(a.recordedAt || a.createdAt) - new Date(b.recordedAt || b.createdAt)
  );

  return sorted.slice(-limit).map((r) => {
    const d = new Date(r.recordedAt || r.createdAt);
    const value = Number(r[cfg.key]);
    return {
      id: r._id,
      value,
      abnormal: isAbnormal(value, cfg),
      label: d.toLocaleDateString(locale || [], { day: 'numeric', month: 'short' }),
      time: d.toLocaleTimeString(locale || [], { hour: '2-digit', minute: '2-digit' }),
      full: d.toLocaleString(locale || []),
      record: r,
    };
  });
};
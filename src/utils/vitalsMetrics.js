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

export const buildSeries = (records, cfg, limit = 7) => {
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
      label: d.toLocaleDateString([], { day: 'numeric', month: 'short' }),
      time: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      full: d.toLocaleString(),
      record: r,
    };
  });
};
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');

const { getMpesaToken, triggerStkPush } = require('./controllers/mpesaController');
const { initializePaystack } = require('./controllers/paystackController');

const authRoutes = require('./routes/authRoutes');
const telemetryRoutes = require('./routes/telemetryRoutes');
const refillRoutes = require('./routes/refillRoutes');
const alertRoutes = require('./routes/alertRoutes');
// Prescription + Adherence routes for the medication-reminder system.
const prescriptionRoutes = require('./routes/prescriptionRoutes');
const adherenceRoutes = require('./routes/adherenceRoutes');
// Care plan routes: doctor writes a plan, the patient sees it.
const carePlanRoutes = require('./routes/carePlanRoutes');
const careTeamRoutes = require('./routes/careTeamRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
// Admin routes: user management
const adminRoutes = require('./routes/adminRoutes');

// Background cron job: generates today's dose logs, sends SMS reminders,
// and marks overdue doses Missed — every 15 minutes.
const { startAdherenceCron } = require('./services/adherenceCronService');

const app = express();
const PORT = process.env.PORT || 5000;

connectDB();

// Start the adherence reminder cron once the process is up. Safe to call
// even if there are zero prescriptions yet — it just runs a no-op cycle.
startAdherenceCron();

app.use(cors({
  origin: ['http://localhost:4000', 'http://localhost:5173', 'http://localhost:5174', 'http://localhost:3000','https://kate544.github.io'],
  methods: ['GET', 'POST', 'OPTIONS', 'DELETE'], // Added DELETE for admin user removal
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/telemetry', telemetryRoutes);
app.use('/api/refills', refillRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/prescriptions', prescriptionRoutes);
app.use('/api/adherence', adherenceRoutes);
app.use('/api/careplans', carePlanRoutes);
app.use('/api/care-team', careTeamRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/admin', adminRoutes); // Admin route

app.post('/api/mpesa/stk', getMpesaToken, triggerStkPush);
app.post('/api/paystack/initialize', initializePaystack);

app.get('/', (req, res) => {
  res.send('AfyaLink CCMS Core API Server Node Operational.');
});

// DEV-ONLY: manually triggers a reminder cycle for testing. It has no
// authentication and can send real SMS, so delete this route before the
// final demo or any deployment.
app.get('/api/_test/run-cron', async (req, res) => {
  const { runAdherenceCycle } = require('./services/adherenceCronService');
  await runAdherenceCycle();
  res.json({ ok: true, message: 'Cron cycle triggered manually' });
});

app.listen(PORT, () => {
  console.log(`🚀 Server monitoring stream active on gateway connection: http://localhost:${PORT}`);
});
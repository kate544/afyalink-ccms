// backend/services/adherenceCronService.js
const cron = require('node-cron');
const Prescription = require('../models/Prescription');
const AdherenceLog = require('../models/AdherenceLog');
const { sendSms } = require('../utils/smsService');

// How late a dose can be before it's written off as Missed.
// Defaults to 60 minutes. Set MISSED_GRACE_MINUTES in backend/.env to shorten
// it for a live demo (e.g. 2) so a missed dose shows up on the doctor's
// dashboard without waiting an hour.
const MISSED_GRACE_MINUTES = Number(process.env.MISSED_GRACE_MINUTES) || 60;

// Builds a Date for "today" at the given "HH:MM", in server-local time.
// 🕒 IMPORTANT: for this to line up with real Kenyan dose times, set
// TZ=Africa/Nairobi in backend/.env. dotenv.config() already runs at the top
// of server.js before this module is required, so process.env.TZ will be
// set before any Date math here runs.
const todayAt = (hhmm) => {
  const [hours, minutes] = hhmm.split(':').map(Number);
  const d = new Date();
  d.setHours(hours, minutes, 0, 0);
  return d;
};

// Step 1: make sure every active prescription has a Pending log for each of
// today's scheduled times. Upserting on (prescription, scheduledFor) means
// running this on every tick (or after a restart) never creates duplicates.
// Returns how many NEW logs were created this cycle.
async function ensureTodaysLogsExist() {
  const prescriptions = await Prescription.find({ active: true });
  let created = 0;

  for (const rx of prescriptions) {
    for (const time of rx.times) {
      const scheduledFor = todayAt(time);
      const result = await AdherenceLog.updateOne(
        { prescription: rx._id, scheduledFor },
        {
          $setOnInsert: {
            prescription: rx._id,
            patient: rx.patient,
            doctor: rx.doctor,
            scheduledFor,
            status: 'Pending',
          },
        },
        { upsert: true }
      );
      created += result.upsertedCount || 0;
    }
  }

  return created;
}

// Step 2: for doses that are due now and haven't been reminded about yet,
// send an SMS nudge via the existing OTP sendSms() integration.
// Returns { sent, failed }.
async function sendDueReminders() {
  const now = new Date();
  const due = await AdherenceLog.find({
    status: 'Pending',
    reminderSentAt: null,
    scheduledFor: { $lte: now },
  })
    .populate('prescription', 'name dosage')
    .populate('patient', 'name phoneNumber');

  let sent = 0;
  let failed = 0;

  for (const log of due) {
    if (!log.patient?.phoneNumber || !log.prescription) continue;

    const result = await sendSms(
      log.patient.phoneNumber,
      `AfyaLink reminder: it's time to take your ${log.prescription.name} (${log.prescription.dosage}).`
    );

    // Only mark the reminder as sent if the SMS actually went out. If it
    // failed (or was skipped because AT_API_KEY isn't set), leave
    // reminderSentAt empty so the next tick retries, instead of silently
    // treating a failed send as done.
    if (result && !result.error && !result.skipped) {
      log.reminderSentAt = now;
      await log.save();
      sent += 1;
    } else {
      failed += 1;
    }
  }

  return { sent, failed };
}

// Step 3: for doses that are still Pending well past their scheduled time,
// write them off as Missed so they surface on the doctor's dashboard.
// Returns how many were marked Missed this cycle.
async function markOverdueAsMissed() {
  const cutoff = new Date(Date.now() - MISSED_GRACE_MINUTES * 60 * 1000);
  const result = await AdherenceLog.updateMany(
    { status: 'Pending', scheduledFor: { $lte: cutoff } },
    { $set: { status: 'Missed' } }
  );
  return result.modifiedCount || 0;
}

async function runAdherenceCycle() {
  try {
    const created = await ensureTodaysLogsExist();
    const { sent, failed } = await sendDueReminders();
    const missed = await markOverdueAsMissed();

    // One summary line per cycle, so it's easy to spot in a noisy terminal
    // and proves the cron is alive even when nothing happened.
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    console.log(
      `⏰ [adherence ${time}] new dose logs: ${created} | reminders sent: ${sent} (failed: ${failed}) | marked missed: ${missed}`
    );
  } catch (error) {
    console.error('❌ Adherence cron cycle failed:', error.message);
  }
}

function startAdherenceCron() {
  // Runs once immediately on boot so the dashboard has data without waiting
  // up to 15 minutes after a fresh server restart, then every 15 minutes.
  runAdherenceCycle();

  cron.schedule('*/15 * * * *', runAdherenceCycle, {
    timezone: 'Africa/Nairobi',
  });

  console.log(
    `⏰ Adherence reminder cron started (every 15 minutes, Africa/Nairobi, missed after ${MISSED_GRACE_MINUTES} min).`
  );
}

// runAdherenceCycle is exported so the dev-only /api/_test/run-cron route can call it.
module.exports = { startAdherenceCron, runAdherenceCycle };
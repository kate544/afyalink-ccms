require('dotenv').config();
const { sendSms } = require('./utils/smsService');

(async () => {
  console.log('📤 Sending test SMS to:', process.env.ALERT_TEST_DOCTOR_PHONE);
  const result = await sendSms(
    process.env.ALERT_TEST_DOCTOR_PHONE,
    'AfyaLink test: SMS pipeline is working.'
  );
  console.log('📥 Result:', JSON.stringify(result, null, 2));
})();
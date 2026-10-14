// backend/utils/smsService.js
const AfricasTalking = require('africastalking');

const africastalking = AfricasTalking({
  apiKey: process.env.AT_API_KEY,
  username: process.env.AT_USERNAME || 'sandbox',
});

const sms = africastalking.SMS;

async function sendSms(to, message) {
  if (!process.env.AT_API_KEY) {
    console.warn('⚠️  AT_API_KEY not set — skipping SMS send (would have sent):', message);
    return { skipped: true };
  }

  try {
    const result = await sms.send({ to: [to], message });
    console.log('📲 SMS dispatched:', JSON.stringify(result));
    return result;
  } catch (error) {
    console.error('❌ SMS send failed:', error.message);
    return { error: error.message };
  }
}

module.exports = { sendSms };
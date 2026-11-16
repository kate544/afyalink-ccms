const axios = require('axios');

const requireEnv = (name) => {
  const value = process.env[name];
  if (!value) {
    const error = new Error(`${name} is not set in backend/.env`);
    error.code = 'CONFIG_MISSING';
    throw error;
  }
  return value;
};

const mpesaBase = () => process.env.MPESA_BASE_URL || 'https://sandbox.safaricom.co.ke';

// Accepts 0712345678, 0112345678, 254712345678, +254712345678 and 712345678.
const normalizePhone = (input) => {
  const digits = String(input || '').replace(/\D/g, '');
  if (/^0[17]\d{8}$/.test(digits)) return `254${digits.slice(1)}`;
  if (/^254[17]\d{8}$/.test(digits)) return digits;
  if (/^[17]\d{8}$/.test(digits)) return `254${digits}`;
  return null;
};

const getMpesaToken = async () => {
  const key = requireEnv('MPESA_CONSUMER_KEY');
  const secret = requireEnv('MPESA_CONSUMER_SECRET');
  const auth = Buffer.from(`${key}:${secret}`).toString('base64');
  const res = await axios.get(`${mpesaBase()}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${auth}` },
  });
  return res.data.access_token;
};

const timestamp = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};

const stkCredentials = () => {
  const shortCode = process.env.MPESA_SHORTCODE || '174379'; // Safaricom's public sandbox shortcode
  const passkey = requireEnv('MPESA_PASSKEY');
  const ts = timestamp();
  return { shortCode, ts, password: Buffer.from(`${shortCode}${passkey}${ts}`).toString('base64') };
};

// Sends the STK prompt to the customer's phone.
const mpesaStkPush = async ({ phone, amount, accountReference, description }) => {
  const token = await getMpesaToken();
  const { shortCode, ts, password } = stkCredentials();
  // Daraja needs SOME callback URL. We confirm payments by querying Daraja, so a public URL
  // is only needed once you deploy and want Safaricom to call us back directly.
  const callback = process.env.MPESA_CALLBACK_URL || 'https://mydomain.com/api/payments/mpesa/callback/not-configured';

  const res = await axios.post(
    `${mpesaBase()}/mpesa/stkpush/v1/processrequest`,
    {
      BusinessShortCode: shortCode,
      Password: password,
      Timestamp: ts,
      TransactionType: 'CustomerPayBillOnline',
      Amount: String(Math.round(amount)),
      PartyA: phone,
      PartyB: shortCode,
      PhoneNumber: phone,
      CallBackURL: callback,
      AccountReference: accountReference || 'AfyaLink CCMS',
      TransactionDesc: description || 'Clinical Consultation Fee',
    },
    { headers: { Authorization: `Bearer ${token}` } }
  );
  return res.data;
};

// Asks Daraja what happened to a prompt. Returns { state: 'success' | 'failed' | 'pending', ... }.
const mpesaStkQuery = async (checkoutRequestId) => {
  const token = await getMpesaToken();
  const { shortCode, ts, password } = stkCredentials();
  try {
    const res = await axios.post(
      `${mpesaBase()}/mpesa/stkpushquery/v1/query`,
      { BusinessShortCode: shortCode, Password: password, Timestamp: ts, CheckoutRequestID: checkoutRequestId },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (res.data.ResultCode === undefined || res.data.ResultCode === null) return { state: 'pending' };
    const code = String(res.data.ResultCode);
    return { state: code === '0' ? 'success' : 'failed', resultCode: code, description: res.data.ResultDesc };
  } catch (error) {
    const body = error.response && error.response.data;
    // While the customer has not answered yet, Daraja replies with an error saying so.
    if (body && (body.errorCode === '500.001.1001' || /being processed/i.test(body.errorMessage || ''))) {
      return { state: 'pending' };
    }
    throw error;
  }
};

const paystackHeaders = () => ({
  Authorization: `Bearer ${requireEnv('PAYSTACK_SECRET_KEY')}`,
  'Content-Type': 'application/json',
});

const paystackInitialize = async ({ email, amountKes, callbackUrl }) => {
  const res = await axios.post(
    'https://api.paystack.co/transaction/initialize',
    { email, amount: Math.round(amountKes * 100), currency: 'KES', callback_url: callbackUrl },
    { headers: paystackHeaders() }
  );
  return res.data; // { status, message, data: { authorization_url, access_code, reference } }
};

// The server checks the payment with Paystack itself; it never trusts the browser's word.
const paystackVerify = async (reference) => {
  const res = await axios.get(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: paystackHeaders(),
  });
  const d = (res.data && res.data.data) || {};
  return {
    status: d.status, // 'success' | 'failed' | 'abandoned' | ...
    amountKes: typeof d.amount === 'number' ? d.amount / 100 : null,
    currency: d.currency,
    reference: d.reference,
    gatewayResponse: d.gateway_response,
  };
};

module.exports = { normalizePhone, mpesaStkPush, mpesaStkQuery, paystackInitialize, paystackVerify };
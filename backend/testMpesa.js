require('dotenv').config();

const BASE = 'https://sandbox.safaricom.co.ke';
const key = (process.env.MPESA_CONSUMER_KEY || '').trim();
const secret = (process.env.MPESA_CONSUMER_SECRET || '').trim();
const shortcode = (process.env.MPESA_SHORTCODE || '').trim();
const passkey = (process.env.MPESA_PASSKEY || '').trim();
const callback = (process.env.MPESA_CALLBACK_URL || '').trim();
const phone = '254712371944'; // your test number

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Accept: 'application/json',
};

const show = async (label, res) => {
  const body = await res.text();
  console.log(`\n${label}: HTTP ${res.status}`);
  console.log(body.slice(0, 400));
  return body;
};

(async () => {
  const auth = Buffer.from(`${key}:${secret}`).toString('base64');
  const tokenRes = await fetch(`${BASE}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${auth}`, ...BROWSER_HEADERS },
  });
  const tokenBody = await show('STEP 1 (token)', tokenRes);
  if (!tokenRes.ok) return;

  const token = JSON.parse(tokenBody).access_token;

  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const ts = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  const password = Buffer.from(`${shortcode}${passkey}${ts}`).toString('base64');

  const stkRes = await fetch(`${BASE}/mpesa/stkpush/v1/processrequest`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...BROWSER_HEADERS,
    },
    body: JSON.stringify({
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: ts,
      TransactionType: 'CustomerPayBillOnline',
      Amount: 1,
      PartyA: phone,
      PartyB: shortcode,
      PhoneNumber: phone,
      CallBackURL: callback,
      AccountReference: 'AfyaLink',
      TransactionDesc: 'Test',
    }),
  });
  await show('STEP 2 (STK push)', stkRes);
})();
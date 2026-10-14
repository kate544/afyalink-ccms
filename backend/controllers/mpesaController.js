// backend/controllers/mpesaController.js
const axios = require('axios');

// 🔴 Replace these strings with keys from your Safaricom Portal Sandbox App
const consumerKey = "h9ed1B76ddo70SLvPm3L1Ti2owdGf6G0PY7c0RDrWBEImUgm";
const consumerSecret = "d2Ik6obq27YSFGFhtEpHXGRoC2ExmZ9NhI6EP80vzWmT8F0pcEe5K2PKptcAL0Qs";
const shortCode = "174379"; // Standard Safaricom Sandbox Lipa Na M-Pesa shortcode
const passkey = "bfb279f9aa9bdbcf158e97dd71a467cd2e0c893059b10f78e6b72ada1ed2c919";

// Middleware to generate M-Pesa API OAuth Token
const getMpesaToken = async (req, res, next) => {
  const auth = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
  try {
    const response = await axios.get(
      'https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials',
      { headers: { Authorization: `Basic ${auth}` } }
    );
    req.token = response.data.access_token;
    next();
  } catch (error) {
    console.error("Daraja Token Exchange Error:", error.message);
    res.status(500).json({ error: "Authorization clearance failure with Safaricom endpoints." });
  }
};

// Main trigger function for handling the Lipa Na M-Pesa STK Push
const triggerStkPush = async (req, res) => {
  const { phone } = req.body;
  const token = req.token;
  
  if (!phone) {
    return res.status(400).json({ error: "A valid target MSISDN mobile number is mandatory." });
  }

  // Generate Timestamp (Format: YYYYMMDDHHMMSS)
  const date = new Date();
  const timestamp = 
    date.getFullYear() +
    ("0" + (date.getMonth() + 1)).slice(-2) +
    ("0" + date.getDate()).slice(-2) +
    ("0" + date.getHours()).slice(-2) +
    ("0" + date.getMinutes()).slice(-2) +
    ("0" + date.getSeconds()).slice(-2);

  // Securely encode Password signature vector
  const password = Buffer.from(`${shortCode}${passkey}${timestamp}`).toString('base64');

  const payload = {
    BusinessShortCode: shortCode,
    Password: password,
    Timestamp: timestamp,
    TransactionType: "CustomerPayBillOnline",
    Amount: "1", // Testing with a baseline transaction of 1 KSH
    PartyA: phone,
    PartyB: shortCode,
    PhoneNumber: phone,
    CallBackURL: "https://mydomain.com/api/mpesa/callback", // Route where Safaricom sends transaction updates
    AccountReference: "AfyaLink CCMS",
    TransactionDesc: "Clinical Consultation Fee"
  };

  try {
    const response = await axios.post(
      'https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest',
      payload,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    res.status(200).json(response.data);
  } catch (error) {
    console.error("STK Push Execution Error:", error.response ? error.response.data : error.message);
    res.status(400).json({ error: "Safaricom gateway rejected the payload handshake." });
  }
};

module.exports = { getMpesaToken, triggerStkPush };
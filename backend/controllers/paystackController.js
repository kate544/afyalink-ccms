const axios = require('axios');

const initializePaystack = async (req, res) => {
  const { email, amount } = req.body;

  try {
    const response = await axios.post(
      'https://api.paystack.co/transaction/initialize',
      {
        email: email || 'kathryn.mwamburi@example.com',
        amount: (amount || 1500) * 100, // Converts KES to lowest unit (1500 KES = 150000 subunit)
        currency: 'KES',
        callback_url: 'http://localhost:4000'
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY || 'sk_test_803070e5441a3ff09db0856568939827ee576c92'}`,
          'Content-Type': 'application/json'
        }
      }
    );

    res.status(200).json(response.data);
  } catch (error) {
    console.error('Paystack Init Error:', error.response?.data || error.message);
    res.status(500).json({
      success: false,
      message: 'Failed to initialize Paystack transaction'
    });
  }
};

module.exports = { initializePaystack };
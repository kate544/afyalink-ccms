// backend/config/db.js
const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const connStr = process.env.MONGO_URI;

    if (!connStr) {
      throw new Error('MONGO_URI is not defined in your .env file.');
    }

    const conn = await mongoose.connect(connStr);
    console.log(`🍃 MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`MongoDB Connection Error: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
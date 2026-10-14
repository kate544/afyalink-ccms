# AfyaLink CCMS

Chronic Care Management System for remote patient monitoring in Kenya.

## Stack
- React (Vite) frontend
- Node.js / Express backend
- MongoDB Atlas
- Africa's Talking (SMS)
- Safaricom M-Pesa + Paystack (payments)
- Jitsi Meet (telehealth)

## Setup

### Backend
- cd backend
- npm install
- cp .env.example .env   # then fill in your values
- node server.js

### Frontend
- cd client
- npm install
- npm run dev

## Features
- Patient vitals logging (BP, glucose, respiratory)
- Real-time telemetry stream to doctor dashboard
- Prescription and adherence tracking
- Automated SMS reminders (cron)
- Refill requests and approvals
- Emergency SOS alerts
- Telehealth scheduling
- Payments (M-Pesa, Paystack)

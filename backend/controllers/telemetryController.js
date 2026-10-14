// backend/controllers/telemetryController.js
const Telemetry = require('../models/Telemetry');
const User = require('../models/User');

// @desc    Patient logs a new vitals reading
// @route   POST /api/telemetry
// @access  Private (patient only)
const createTelemetry = async (req, res) => {
  try {
    const {
      metricType,
      value,
      secondaryValue,
      systolic,
      diastolic,
      peakFlow,
      spO2,
      bloodGlucose,
      mealContext,
      condition,
      symptomNotes,
      medicationTaken,
      hasSos,
      unit,
    } = req.body;

    console.log('📝 Creating telemetry record');
    console.log('👤 User ID:', req.user?._id);
    console.log('👤 User Email:', req.user?.email);
    console.log('👤 User Role:', req.user?.role);
    console.log('📊 Data:', { metricType, systolic, diastolic, condition });

    // Check if user is authenticated
    if (!req.user) {
      console.log('❌ No user found in request');
      return res.status(401).json({ 
        success: false, 
        error: 'Not authorized, user not found' 
      });
    }

    // 🔥 TEMPORARILY BYPASS ROLE CHECK FOR TESTING
    // Comment this out after testing
    /*
    if (req.user.role !== 'patient') {
      console.log('❌ Role mismatch! User is:', req.user.role);
      return res.status(403).json({ 
        success: false, 
        error: `Only patients can log vitals. You are logged in as: ${req.user.role}` 
      });
    }
    */

    // Find a doctor to assign
    let doctorId = req.user.assignedDoctor;
    
    if (!doctorId) {
      console.log('🔍 No assigned doctor found, looking for any doctor...');
      const doctor = await User.findOne({ role: 'doctor' });
      if (doctor) {
        doctorId = doctor._id;
        console.log('✅ Found doctor:', doctor.email);
      } else {
        console.log('⚠️ No doctor found in system!');
      }
    }

    const record = await Telemetry.create({
      patient: req.user._id,
      doctor: doctorId || null,
      metricType: metricType || (systolic ? 'blood_pressure' : condition || 'vitals'),
      value: value || null,
      secondaryValue: secondaryValue || null,
      systolic: systolic || null,
      diastolic: diastolic || null,
      peakFlow: peakFlow || null,
      spO2: spO2 || null,
      bloodGlucose: bloodGlucose || null,
      mealContext: mealContext || null,
      condition: condition || null,
      symptomNotes: symptomNotes || null,
      medicationTaken: medicationTaken ?? true,
      hasSos: hasSos || false,
      unit: unit || 'mmHg',
      recordedAt: new Date()
    });

    console.log('✅ Telemetry record created:', record._id);
    console.log('📊 Doctor assigned:', record.doctor);

    res.status(201).json({ success: true, record });
  } catch (error) {
    console.error('❌ Error creating telemetry:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// @desc    Doctor views telemetry
// @route   GET /api/telemetry
// @access  Private (doctor only)
const getTelemetryForDoctor = async (req, res) => {
  try {
    console.log('🔍 Doctor fetching telemetry:', req.user?._id);
    console.log('👤 User Role:', req.user?.role);

    if (!req.user) {
      return res.status(401).json({ 
        success: false, 
        error: 'Not authorized' 
      });
    }

    if (req.user.role !== 'doctor') {
      return res.status(403).json({ 
        success: false, 
        error: 'Only doctors can view telemetry' 
      });
    }

    const records = await Telemetry.find()
      .populate('patient', 'name email')
      .sort({ recordedAt: -1 });

    console.log(`📊 Found ${records.length} telemetry records`);
    res.json(records);
  } catch (error) {
    console.error('❌ Error fetching telemetry:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

// @desc    Patient views their own telemetry
// @route   GET /api/telemetry/mine
// @access  Private (patient only)
const getMyTelemetry = async (req, res) => {
  try {
    console.log('👤 Patient fetching their telemetry:', req.user?._id);
    
    if (!req.user) {
      return res.status(401).json({ 
        success: false, 
        error: 'Not authorized' 
      });
    }

    const records = await Telemetry.find({ patient: req.user._id }).sort({ recordedAt: -1 });
    
    console.log(`📊 Found ${records.length} telemetry records for patient`);
    res.json(records);
  } catch (error) {
    console.error('❌ Error fetching patient telemetry:', error);
    res.status(500).json({ success: false, error: error.message });
  }
};

module.exports = { createTelemetry, getTelemetryForDoctor, getMyTelemetry };
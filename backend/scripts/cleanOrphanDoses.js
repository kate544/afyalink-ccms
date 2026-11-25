require('dotenv').config();
const mongoose = require('mongoose');

const APPLY = process.argv.includes('--apply');

(async () => {
  // Use the same variable name your server.js passes to mongoose.connect()
  await mongoose.connect(process.env.MONGO_URI);
  const db = mongoose.connection.db;

  const names = (await db.listCollections().toArray()).map((c) => c.name);
  if (!names.includes('adherencelogs') || !names.includes('prescriptions')) {
    console.log('Could not find the expected collections. Found:', names);
    process.exit(1);
  }

  const orphans = await db.collection('adherencelogs').aggregate([
    { $lookup: { from: 'prescriptions', localField: 'prescription', foreignField: '_id', as: 'rx' } },
    { $match: { rx: { $size: 0 } } },
    { $project: { _id: 1, status: 1, scheduledFor: 1 } }
  ]).toArray();

  console.log(`Found ${orphans.length} dose log(s) whose prescription was deleted.`);
  orphans.forEach((o) => console.log(` - ${o._id}  ${o.status}  ${o.scheduledFor}`));

  if (APPLY && orphans.length > 0) {
    const result = await db.collection('adherencelogs').deleteMany({ _id: { $in: orphans.map((o) => o._id) } });
    console.log(`✅ Deleted ${result.deletedCount} orphaned dose log(s).`);
  } else if (orphans.length > 0) {
    console.log('Dry run only. Run again with --apply to delete them.');
  }

  process.exit(0);
})();
import 'dotenv/config';
import { ensureAdmin } from '../services/bootstrap.service.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';

/* Usage: npm run seed:admin  (requires MONGO_URI, ADMIN_EMAIL, ADMIN_PASSWORD) */
async function run() {
  if (!env.admin.email || !env.admin.password) {
    console.error('ADMIN_EMAIL and ADMIN_PASSWORD must be set in server/.env');
    process.exit(1);
  }
  await connectDB(env.mongoUri);
  const admin = await ensureAdmin();
  if (admin) console.log(`Admin ready: ${admin.email} (@${admin.username})`);
  await disconnectDB();
}

run().catch((err) => {
  console.error('Failed to seed admin:', err.message);
  process.exit(1);
});

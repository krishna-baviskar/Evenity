import { Client } from 'pg';
import { convertInventory } from '../events/convert-inventory.ts';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const db = new Client({ connectionString: process.env.DATABASE_URL });
const apply = process.argv.includes('--apply');
await db.connect();
try {
  console.log(
    apply ? 'Converted' : 'Preview (rolled back)',
    await convertInventory(db, !apply),
  );
} finally {
  await db.end();
}

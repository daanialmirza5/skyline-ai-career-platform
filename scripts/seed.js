// npm run seed  → wipes and re-creates the demo data for both colleges.
import 'dotenv/config';
import { open } from '../src/db.js';
import { seed } from '../src/seed.js';

open();
const t0 = Date.now();
seed({ force: process.argv.includes('--reset') });
console.log(`Seeded demo data in ${Date.now() - t0} ms`);

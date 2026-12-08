/** CLI: migrate + (re)seed the SQLite database. `npm run db:seed` */
import { db } from "../src/db";
import { seedDatabase } from "../src/db/seed/run";

await seedDatabase(db);
db.$client.close();

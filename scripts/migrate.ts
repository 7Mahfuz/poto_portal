import "./load-env";
import { getDb, dbKind } from "../src/db";

// Runs Drizzle migrations (and seeds demo data into an empty database).
// For Supabase: set DATABASE_URL in .env.local first.
getDb()
  .then(() => {
    console.log(`Database ready (${dbKind()}).`);
    process.exit(0);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

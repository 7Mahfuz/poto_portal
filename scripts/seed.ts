import "./load-env";
import { getDb } from "../src/db";

// Migrations + demo seed run automatically on an empty database; this script just triggers them.
getDb()
  .then(() => {
    console.log("Seed done (demo data is only inserted into an empty database).");
    process.exit(0);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

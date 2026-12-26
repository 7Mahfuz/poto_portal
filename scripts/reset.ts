import "./load-env";
import fs from "node:fs";
import path from "node:path";

// Deletes the LOCAL demo database and uploaded files (.data). Never touches Supabase.
if (process.env.DATABASE_URL) {
  console.error("DATABASE_URL is set: refusing to reset. This script only clears the local demo data in .data/.");
  process.exit(1);
}
const dir = path.join(process.cwd(), ".data");
fs.rmSync(dir, { recursive: true, force: true });
console.log("Local demo data removed. It is re-created with fresh demo data on the next start.");

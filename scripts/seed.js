import "dotenv/config";
import { pool } from "../src/server/db";
import { seedDemo } from "../src/server/seed";

seedDemo()
  .then(async () => {
    console.log("Demo data loaded. Sign in as priya@brightworks.example / demo-password-123");
    await pool.end();
  })
  .catch(async (err) => {
    console.error(err);
    await pool.end();
    process.exit(1);
  });

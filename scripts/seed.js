import "dotenv/config";
import mongoose from "mongoose";
import { connect } from "../server/start.js";
import { seedDemo } from "./demo-data.js";
if (!process.env.DEMO_PASSWORD || process.env.DEMO_PASSWORD.length < 12)
  throw new Error(
    "Set DEMO_PASSWORD (12+ characters) before seeding a configured database.",
  );
await connect(process.env.MONGO_URI);
try {
  await seedDemo(process.env.DEMO_PASSWORD);
} finally {
  await mongoose.disconnect();
}

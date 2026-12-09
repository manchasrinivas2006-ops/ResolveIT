import "dotenv/config";
import { randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import mongoose from "mongoose";
import { createServer } from "vite";
import { MongoMemoryServer } from "mongodb-memory-server";
import { connect } from "../server/start.js";
import { createApp } from "../server/app.js";
import { seedDemo } from "./demo-data.js";

const local = !process.env.MONGO_URI;
let mongo;
if (local) {
  await mkdir(".local/db", { recursive: true });
  mongo = await MongoMemoryServer.create({
    instance: {
      dbPath: ".local/db",
      dbName: "resolveit",
      storageEngine: "wiredTiger",
    },
  });
}
await connect(local ? mongo.getUri("resolveit") : process.env.MONGO_URI);
if (local) await seedDemo("ResolveIT-demo");
const app = createApp(
  process.env.JWT_SECRET || randomBytes(48).toString("hex"),
);
const vite = await createServer({
  server: { middlewareMode: true },
  appType: "spa",
});
app.use(vite.middlewares);
const server = app.listen(process.env.PORT || 5173, "127.0.0.1", () =>
  console.log("ResolveIT at http://127.0.0.1:" + server.address().port),
);
async function stop() {
  server.close();
  await vite.close();
  await mongoose.disconnect();
  await mongo?.stop({ doCleanup: false });
  process.exit();
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);


import "dotenv/config";
import mongoose from "mongoose";
import express from "express";
import { createApp } from "./app.js";

export async function connect(uri) {
  if (!uri)
    throw new Error(
      "Set MONGO_URI in .env or use npm run dev for a local demo.",
    );
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  await Promise.all(
    Object.values(mongoose.models).map((model) => model.init()),
  );
}

if (import.meta.main) {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32 || secret.startsWith("replace-with"))
    throw new Error("Set a random JWT_SECRET in .env.");

  await connect(process.env.MONGO_URI);
  if (process.env.DEMO_ACCOUNT_PASSWORDS) {
    const passwords = JSON.parse(process.env.DEMO_ACCOUNT_PASSWORDS);
    if (!passwords || typeof passwords !== "object" || Array.isArray(passwords))
      throw new Error("DEMO_ACCOUNT_PASSWORDS must be an object keyed by demo account.");
    const { seedDemo } = await import("../scripts/demo-data.js");
    await seedDemo(passwords, {
      syncPasswords: process.env.SYNC_DEMO_PASSWORDS === "true",
    });
  }

  const app = createApp(secret, process.env.NODE_ENV === "production");

  // Trust Render's reverse proxy
  app.set("trust proxy", 1);

  app.use(express.static("dist"));

  app.listen(process.env.PORT || 3000, () =>
    console.log("ResolveIT server ready."),
  );
}

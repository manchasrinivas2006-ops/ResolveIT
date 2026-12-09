import "dotenv/config";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { once } from "node:events";
import { chromium } from "playwright";
import express from "express";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { connect } from "../server/start.js";
import { createApp } from "../server/app.js";
import { seedDemo } from "../scripts/demo-data.js";

const db = await MongoMemoryServer.create();
let browser, server;
try {
  await connect(db.getUri());
  await seedDemo("ResolveIT-demo");
  const app = createApp("isolated-browser-test");
  app.use(express.static("dist"));
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1400, height: 900 },
  });
  await page.goto("http://127.0.0.1:" + server.address().port);
  async function login(account) {
    await page.getByLabel("Email").fill(account + "@resolveit.test");
    await page.getByLabel("Password").fill("ResolveIT-demo");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByRole("heading", { name: "Service overview" }).waitFor();
  }
  await login("employee");
  await page
    .getByRole("button", { name: "Office Wi-Fi disconnects on floor two" })
    .waitFor();
  if (process.env.CAPTURE_DEMO) {
    await mkdir("docs", { recursive: true });
    await page.screenshot({ path: "docs/queue.png" });
  }
  await page.getByRole("button", { name: "New ticket" }).click();
  const title = "Engineering floor lost network access";
  await page.getByLabel("Title", { exact: true }).fill(title);
  await page
    .getByLabel("Description")
    .fill("The engineering team cannot reach internal services.");
  await page.getByLabel("Impact").selectOption("HIGH");
  await page.getByLabel("Urgency").selectOption("HIGH");
  await page.getByRole("button", { name: "Submit ticket" }).click();
  await page.getByRole("heading", { name: title }).waitFor();
  const assigned = await page
    .locator("dl div")
    .filter({ hasText: "Assigned to" })
    .locator("dd")
    .innerText();
  await page.getByRole("button", { name: "Sign out" }).click();
  await login(assigned === "Sam Rivera" ? "agent" : "agent2");
  await page.getByRole("button", { name: title }).click();
  await page.getByRole("button", { name: "Start work" }).click();
  await page
    .getByLabel("Add a comment")
    .fill("Connectivity restored after replacing the failed switch.");
  await page.getByRole("button", { name: "Post comment" }).click();
  await page
    .getByText("Connectivity restored after replacing the failed switch.", {
      exact: false,
    })
    .first()
    .waitFor();
  await page.getByRole("button", { name: "Resolve ticket" }).click();
  await page.getByText("Met", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Sign out" }).click();
  await login("employee");
  await page.getByRole("button", { name: title }).click();
  await page.getByRole("button", { name: "Close ticket" }).click();
  await page.locator(".badge.CLOSED").waitFor();
  await page.reload();
  await page.getByRole("button", { name: title }).click();
  assert.equal(await page.locator(".badge.CLOSED").innerText(), "Closed");
  if (process.env.CAPTURE_DEMO)
    await page.screenshot({ path: "docs/ticket.png", fullPage: true });
  console.log(
    "Browser workflow passed: create, assign, comment, resolve, close, reload.",
  );
} finally {
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  await db.stop();
}

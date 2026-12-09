import "dotenv/config";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "../server/app.js";
import { User, Ticket } from "../server/models.js";
import { connect } from "../server/start.js";

let mongo;
const app = createApp("integration-test-key");
const path = "/api/v1";
const password = "integration-password";
before(async () => {
  mongo = await MongoMemoryServer.create();
  await connect(mongo.getUri());
});
after(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});
async function employee(name) {
  const session = request.agent(app);
  const registration = await session
    .post(path + "/auth/register")
    .send({ name, email: name + "@example.test", password, role: "ADMIN" })
    .expect(201);
  assert.equal(registration.body.role, "EMPLOYEE");
  return session;
}
async function staff(name, role) {
  const email = name + "@example.test";
  const user = await User.create({
    name,
    email,
    passwordHash: await bcrypt.hash(password, 4),
    role,
  });
  const session = request.agent(app);
  await session
    .post(path + "/auth/login")
    .send({ email, password })
    .expect(200);
  return { user, session };
}
test("Registration stores a password hash and login establishes an employee session", async () => {
  const credentials = { email: "LoginCheck@example.test", password };
  const registration = { ...credentials, name: "Login check" };
  await request(app)
    .post(path + "/auth/register")
    .send(registration)
    .expect(201);
  const user = await User.findOne({
    email: credentials.email.toLowerCase(),
  }).select("+passwordHash");
  assert.ok(user);
  assert.notEqual(user.passwordHash, password);
  assert.ok(await bcrypt.compare(password, user.passwordHash));
  await request(app)
    .post(path + "/auth/register")
    .send({ ...registration, email: credentials.email.toLowerCase() })
    .expect(409);
  const session = request.agent(app);
  await session
    .post(path + "/auth/login")
    .send({ ...credentials, password: "incorrect" })
    .expect(401);
  await session.get(path + "/auth/me").expect(401);
  await session
    .post(path + "/auth/login")
    .send(credentials)
    .expect(200);
  const { body } = await session.get(path + "/auth/me").expect(200);
  assert.deepEqual(body, {
    id: user.id,
    name: registration.name,
    role: "EMPLOYEE",
  });
});

test("Ticket creation validates input and persists the server-calculated deadline and owner", async () => {
  const owner = await employee("CreationCheck");
  const endpoint = path + "/tickets";
  const input = {
    title: "Floor network down",
    description: "All desks affected",
    category: "Network",
    impact: "HIGH",
    urgency: "HIGH",
  };
  const before = await Ticket.countDocuments();
  await request(app).post(endpoint).send(input).expect(401);
  for (const invalid of [
    { title: " " },
    { impact: "UNKNOWN" },
    { urgency: "" },
    { category: "Invalid" },
  ]) {
    await owner
      .post(endpoint)
      .send({ ...input, ...invalid })
      .expect(400);
  }
  assert.equal(await Ticket.countDocuments(), before);
  const { body } = await owner.post(endpoint).send(input).expect(201);
  const saved = await Ticket.findById(body._id);
  const { body: requester } = await owner.get(path + "/auth/me").expect(200);
  assert.equal(saved.createdBy.toString(), requester.id);
  assert.equal(saved.status, "OPEN");
  assert.equal(saved.priority, "CRITICAL");
  assert.equal(saved.dueAt - saved.createdAt, 2 * 3600000);
  const detail = await owner.get(endpoint + "/" + saved.id).expect(200);
  assert.equal(detail.body.dueAt, saved.dueAt.toISOString());
});

test("Ticket lifecycle persists, balances assignments, and enforces ownership and transitions", async () => {
  const owner = await employee("Maya"),
    other = await employee("Bea");
  const endpoint = path + "/tickets";
  const input = {
    title: "Office outage",
    description: "Office network unavailable",
    impact: "HIGH",
    urgency: "HIGH",
    category: "Network",
    priority: "LOW",
  };
  await request(app).get(endpoint).expect(401);
  await owner
    .post(endpoint)
    .send({ ...input, title: " " })
    .expect(400);
  const waiting = await owner.post(endpoint).send(input).expect(201);
  assert.equal(waiting.body.assignedTo, null);
  const first = await staff("Sam", "AGENT"),
    second = await staff("Ari", "AGENT"),
    admin = await staff("Jo", "ADMIN");
  const { body: t } = await owner.post(endpoint).send(input).expect(201);
  const detail = endpoint + "/" + t._id;
  assert.equal(t.assignedTo._id, first.user.id);
  assert.equal(t.priority, "CRITICAL");
  assert.equal(Date.parse(t.dueAt) - Date.parse(t.createdAt), 7200000);
  const another = await owner.post(endpoint).send(input).expect(201);
  assert.equal(another.body.assignedTo._id, second.user.id);
  await other.get(detail).expect(404);
  await other
    .post(detail + "/comments")
    .send({ message: "Hello" })
    .expect(404);
  await second.session
    .patch(detail + "/status")
    .send({ status: "IN_PROGRESS" })
    .expect(404);
  await owner
    .patch(detail + "/status")
    .send({ status: "IN_PROGRESS" })
    .expect(403);
  await first.session
    .patch(detail + "/status")
    .send({ status: "CLOSED" })
    .expect(400);
  await first.session
    .patch(detail + "/status")
    .send({ status: "IN_PROGRESS" })
    .expect(200);
  await first.session
    .post(detail + "/comments")
    .send({ message: "Switch restored." })
    .expect(201);
  const resolved = await first.session
    .patch(detail + "/status")
    .send({ status: "RESOLVED" })
    .expect(200);
  await owner
    .patch(detail + "/status")
    .send({ status: "CLOSED" })
    .expect(200);
  const stored = await Ticket.findById(t._id);
  assert.equal(stored.status, "CLOSED");
  assert.equal(stored.resolvedAt.toISOString(), resolved.body.resolvedAt);
  assert.equal(stored.history.length, 4);
  assert.equal(stored.comments[0].message, "Switch restored.");
  await owner
    .patch(detail + "/assign")
    .send({ agentId: second.user.id })
    .expect(403);
  await admin.session
    .patch(endpoint + "/" + waiting.body._id + "/assign")
    .send({ agentId: second.user.id })
    .expect(200);
  const workload = await admin.session.get(path + "/agents").expect(200);
  assert.deepEqual(
    workload.body.map((a) => a.workload),
    [0, 2],
  );
  await owner.post(path + "/auth/logout").expect(204);
  await owner.get(endpoint).expect(401);
});

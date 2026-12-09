import express from "express";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { rateLimit } from "express-rate-limit";
import { User, Ticket, categories } from "./models.js";
import { policy, sla, levels, nextStatus, active } from "./policy.js";

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
function field(body, key, max, choices) {
  const value = body?.[key];
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > max ||
    (choices && !choices.includes(value))
  ) {
    fail(400, "Invalid " + key + ".");
  }
  return value.trim();
}
const publicUser = (u) => ({ id: u.id, name: u.name, role: u.role });
function scope(user) {
  if (user.role === "ADMIN") return {};
  return user.role === "AGENT"
    ? { assignedTo: user._id }
    : { createdBy: user._id };
}
async function agentsByWorkload() {
  const [agents, counts] = await Promise.all([
    User.find({ role: "AGENT", active: true }).sort({ createdAt: 1, _id: 1 }),
    Ticket.aggregate([
      { $match: { status: { $in: active } } },
      { $group: { _id: "$assignedTo", count: { $sum: 1 } } },
    ]),
  ]);
  const workload = new Map(counts.map((row) => [String(row._id), row.count]));
  return agents
    .map((agent) => ({
      ...publicUser(agent),
      workload: workload.get(agent.id) ?? 0,
    }))
    .sort((a, b) => a.workload - b.workload);
}
const people = ["createdBy", "assignedTo"].map((path) => ({
  path,
  select: "name",
}));
function present(ticket) {
  return { ...ticket.toObject(), sla: sla(ticket) };
}

export function createApp(secret, secure = false) {
  const app = express();
  const api = express.Router();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "24kb" }), cookieParser());
  app.use("/api/v1", api);
  const cookie = { httpOnly: true, sameSite: "strict", secure, path: "/" };
  function login(res, user, status = 200) {
    const token = jwt.sign({ sub: user.id }, secret, { expiresIn: "8h" });
    res
      .cookie("session", token, { ...cookie, maxAge: 8 * 3600000 })
      .status(status)
      .json(publicUser(user));
  }
  api.use(
    "/auth",
    rateLimit({
      windowMs: 15 * 60000,
      limit: 80,
      skipSuccessfulRequests: true,
      message: { error: "Too many attempts. Try again later." },
    }),
  );
  api.post("/auth/register", async (req, res) => {
    const name = field(req.body, "name", 80);
    const email = field(req.body, "email", 254).toLowerCase();
    const password = req.body.password;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      fail(400, "Enter a valid email.");
    if (
      typeof password !== "string" ||
      password.length < 8 ||
      Buffer.byteLength(password) > 72
    )
      fail(
        400,
        "Use a password with at least 8 characters and at most 72 bytes.",
      );
    const user = await User.create({
      name,
      email,
      passwordHash: await bcrypt.hash(password, 10),
    });
    login(res, user, 201);
  });
  api.post("/auth/login", async (req, res) => {
    const email = field(req.body, "email", 254).toLowerCase();
    const user = await User.findOne({ email, active: true }).select(
      "+passwordHash",
    );
    if (
      typeof req.body.password !== "string" ||
      !user ||
      !(await bcrypt.compare(req.body.password, user.passwordHash))
    )
      fail(401, "Incorrect email or password.");
    login(res, user);
  });
  api.post("/auth/logout", (req, res) =>
    res.clearCookie("session", cookie).sendStatus(204),
  );
  api.use(async (req, res, next) => {
    let claims;
    try {
      claims = jwt.verify(req.cookies.session, secret, {
        algorithms: ["HS256"],
      });
    } catch {
      fail(401, "Please sign in.");
    }
    req.user = await User.findOne({ _id: claims.sub, active: true });
    if (!req.user) fail(401, "Please sign in.");
    next();
  });
  api.get("/auth/me", (req, res) => res.json(publicUser(req.user)));
  api.get("/agents", async (req, res) => {
    if (req.user.role !== "ADMIN") fail(403, "Administrator access required.");
    res.json(await agentsByWorkload());
  });
  api.get("/tickets", async (req, res) => {
    const tickets = await Ticket.find(scope(req.user))
      .select("-comments -history -description")
      .populate(people)
      .sort({ createdAt: -1 });
    res.json(tickets.map(present));
  });
  api.post("/tickets", async (req, res) => {
    if (req.user.role !== "EMPLOYEE") fail(403, "Employee access required.");
    const title = field(req.body, "title", 140),
      description = field(req.body, "description", 4000);
    const category = field(req.body, "category", 20, categories);
    const impact = field(req.body, "impact", 10, levels),
      urgency = field(req.body, "urgency", 10, levels);
    const now = new Date();
    const [agent] = await agentsByWorkload();
    const ticket = await Ticket.create({
      title,
      description,
      category,
      impact,
      urgency,
      ...policy(impact, urgency, now),
      assignedTo: agent?.id,
      createdBy: req.user.id,
      createdAt: now,
      history: [{ actor: req.user.name, status: "OPEN", at: now }],
    });
    res.status(201).json(present(await ticket.populate(people)));
  });
  api.use("/tickets/:id", async (req, res, next) => {
    if (!mongoose.isObjectIdOrHexString(req.params.id))
      fail(400, "Invalid ticket ID.");
    req.ticket = await Ticket.findOne({
      _id: req.params.id,
      ...scope(req.user),
    });
    if (!req.ticket) fail(404, "Ticket unavailable.");
    next();
  });
  api.get("/tickets/:id", async (req, res) =>
    res.json(present(await req.ticket.populate(people))),
  );
  api.post("/tickets/:id/comments", async (req, res) => {
    req.ticket.comments.push({
      author: req.user.name,
      message: field(req.body, "message", 1000),
      at: new Date(),
    });
    await req.ticket.save();
    res.status(201).json(present(await req.ticket.populate(people)));
  });
  api.patch("/tickets/:id/status", async (req, res) => {
    const status = field(req.body, "status", 20);
    if (nextStatus[req.ticket.status] !== status)
      fail(400, "Invalid status transition.");
    const role = status === "CLOSED" ? "EMPLOYEE" : "AGENT";
    if (![role, "ADMIN"].includes(req.user.role))
      fail(403, "Your role cannot perform this action.");
    const at = new Date();
    req.ticket.status = status;
    if (status === "RESOLVED") req.ticket.resolvedAt = at;
    req.ticket.history.push({ actor: req.user.name, status, at });
    await req.ticket.save();
    res.json(present(await req.ticket.populate(people)));
  });
  api.patch("/tickets/:id/assign", async (req, res) => {
    if (req.user.role !== "ADMIN") fail(403, "Administrator access required.");
    const id = req.body?.agentId;
    if (
      !mongoose.isObjectIdOrHexString(id) ||
      !(await User.exists({ _id: id, role: "AGENT", active: true }))
    )
      fail(400, "Choose an active agent.");
    req.ticket.assignedTo = id;
    await req.ticket.save();
    res.json(present(await req.ticket.populate(people)));
  });
  api.use((req, res) => res.status(404).json({ error: "Unknown API route." }));
  app.use((err, req, res, next) => {
    if (err.code === 11000)
      return res.status(409).json({ error: "Email already registered." });
    if (err.name === "VersionError")
      return res
        .status(409)
        .json({ error: "Ticket changed. Refresh and retry." });
    const status = err.status ?? 500;
    const message =
      status >= 500
        ? "Service unavailable. Try again later."
        : err.type
          ? "Invalid request body."
          : err.message;
    res.status(status).json({ error: message });
  });
  return app;
}

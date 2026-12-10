import bcrypt from "bcryptjs";
import { User, Ticket } from "../server/models.js";
import { policy } from "../server/policy.js";

export async function seedDemo(password, { syncPasswords = false } = {}) {
  const users = [];
  for (const [name, local, role] of [
    ["Maya Patel", "employee", "EMPLOYEE"],
    ["Sam Rivera", "agent", "AGENT"],
    ["Ari Shah", "agent2", "AGENT"],
    ["Jordan Lee", "admin", "ADMIN"],
  ]) {
    const accountPassword =
      typeof password === "string" ? password : password[local];
    if (
      typeof accountPassword !== "string" ||
      accountPassword.length < 8 ||
      Buffer.byteLength(accountPassword) > 72
    )
      throw new Error(
        "Each demo password must be at least 8 characters and at most 72 bytes.",
      );
    const passwordHash = await bcrypt.hash(accountPassword, 10);
    const user = await User.findOneAndUpdate(
      { email: local + "@resolveit.test" },
      { $setOnInsert: { name, role, passwordHash } },
      { upsert: true, returnDocument: "after" },
    ).select("+passwordHash");
    if (syncPasswords && user.role !== role)
      throw new Error("Unexpected role for demo account " + local);
    if (
      syncPasswords &&
      !(await bcrypt.compare(accountPassword, user.passwordHash))
    ) {
      user.passwordHash = passwordHash;
      await user.save();
    }
    users.push(user);
  }
  const [employee, sam, ari] = users;
  if (await Ticket.exists({ createdBy: employee._id })) return;
  const examples = [
    [
      "Office Wi-Fi disconnects on floor two",
      "Network",
      "HIGH",
      "HIGH",
      1,
      "OPEN",
      sam,
    ],
    [
      "Design team needs shared drive access",
      "Access",
      "MEDIUM",
      "MEDIUM",
      4,
      "IN_PROGRESS",
      ari,
    ],
    [
      "Replacement keyboard for reception",
      "Hardware",
      "LOW",
      "LOW",
      6,
      "OPEN",
      ari,
    ],
    [
      "VPN client fails after update",
      "Software",
      "MEDIUM",
      "HIGH",
      12,
      "IN_PROGRESS",
      sam,
    ],
    [
      "Conference room display flickers",
      "Hardware",
      "LOW",
      "MEDIUM",
      25,
      "RESOLVED",
      sam,
    ],
  ];
  for (const [
    title,
    category,
    impact,
    urgency,
    age,
    status,
    agent,
  ] of examples) {
    const createdAt = new Date(Date.now() - age * 3600000);
    const history = [{ actor: employee.name, status: "OPEN", at: createdAt }];
    if (status !== "OPEN")
      history.push({
        actor: agent.name,
        status: "IN_PROGRESS",
        at: new Date(+createdAt + 600000),
      });
    const resolvedAt =
      status === "RESOLVED" ? new Date(+createdAt + 3600000) : undefined;
    if (resolvedAt) history.push({ actor: agent.name, status, at: resolvedAt });
    await Ticket.create({
      title,
      category,
      impact,
      urgency,
      status,
      description: title + ". Please investigate and share an update.",
      createdBy: employee,
      assignedTo: agent,
      createdAt,
      history,
      resolvedAt,
      ...policy(impact, urgency, createdAt),
    });
  }
}

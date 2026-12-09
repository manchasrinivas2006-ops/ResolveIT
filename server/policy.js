export const levels = ["LOW", "MEDIUM", "HIGH"];
const matrix = [
  ["LOW", "NORMAL", "HIGH"],
  ["NORMAL", "HIGH", "HIGH"],
  ["HIGH", "CRITICAL", "CRITICAL"],
];
export const hours = { LOW: 48, NORMAL: 24, HIGH: 8, CRITICAL: 2 };
export const active = ["OPEN", "IN_PROGRESS"];
export const nextStatus = {
  OPEN: "IN_PROGRESS",
  IN_PROGRESS: "RESOLVED",
  RESOLVED: "CLOSED",
};

export function policy(impact, urgency, createdAt) {
  const priority = matrix[levels.indexOf(impact)]?.[levels.indexOf(urgency)];
  if (!priority) throw new Error("Unknown impact or urgency");
  return {
    priority,
    dueAt: new Date(createdAt.getTime() + hours[priority] * 3600000),
  };
}

export function sla(ticket, now = new Date()) {
  if ((ticket.resolvedAt ?? now) > ticket.dueAt) return "BREACHED";
  return ticket.resolvedAt ? "MET" : "ON_TRACK";
}

import test from "node:test";
import assert from "node:assert/strict";
import { policy, sla, levels } from "../server/policy.js";
const start = new Date("2026-01-15T04:30:00Z");
const expected = [
  ["LOW", "NORMAL", "HIGH"],
  ["NORMAL", "HIGH", "HIGH"],
  ["HIGH", "CRITICAL", "CRITICAL"],
];
for (const [i, impact] of levels.entries()) {
  for (const [j, urgency] of levels.entries()) {
    test(impact + " impact / " + urgency + " urgency", () => {
      const result = policy(impact, urgency, start);
      const priority = expected[i][j];
      assert.equal(result.priority, priority);
      assert.equal(
        (result.dueAt - start) / 3600000,
        { LOW: 48, NORMAL: 24, HIGH: 8, CRITICAL: 2 }[priority],
      );
    });
  }
}
test("SLA at the deadline and one millisecond later, before and after resolution", () => {
  const late = new Date(+start + 1);
  assert.equal(sla({ dueAt: start }, start), "ON_TRACK");
  assert.equal(sla({ dueAt: start }, late), "BREACHED");
  assert.equal(sla({ dueAt: start, resolvedAt: start }, late), "MET");
  assert.equal(sla({ dueAt: start, resolvedAt: late }, late), "BREACHED");
});

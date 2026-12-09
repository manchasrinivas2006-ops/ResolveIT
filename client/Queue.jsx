import React, { useState } from "react";
import { label, date } from "./api.js";
export const Badge = ({ value }) => (
  <span className={"badge " + value}>{label(value)}</span>
);
export function Queue({ tickets, open }) {
  const [query, setQuery] = useState(""),
    [status, setStatus] = useState("");
  const visible = tickets.filter(
    (t) =>
      (!status || t.status === status) &&
      (t.title + " " + t.category).toLowerCase().includes(query.toLowerCase()),
  );
  const finished = tickets.filter((t) => t.resolvedAt);
  const compliance = finished.length
    ? Math.round(
        (100 * finished.filter((t) => t.sla === "MET").length) /
          finished.length,
      ) + "%"
    : "—";
  return (
    <>
      <section className="stats">
        {[
          ["Active tickets", tickets.filter((t) => !t.resolvedAt).length],
          [
            "In progress",
            tickets.filter((t) => t.status === "IN_PROGRESS").length,
          ],
          [
            "Overdue now",
            tickets.filter((t) => !t.resolvedAt && t.sla === "BREACHED").length,
          ],
          ["SLA compliance", compliance],
        ].map(([k, v]) => (
          <div key={k}>
            <span>{k}</span>
            <strong>{v}</strong>
          </div>
        ))}
      </section>
      <section className="panel">
        <div className="toolbar">
          <h2>Ticket queue</h2>
          <div>
            <input
              aria-label="Search tickets"
              placeholder="Search tickets…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">All statuses</option>
              {["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"].map((v) => (
                <option value={v} key={v}>
                  {label(v)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {["Ticket", "Priority", "Status", "Assigned to", "SLA"].map(
                  (v) => (
                    <th key={v}>{v}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {visible.map((t) => (
                <tr key={t._id}>
                  <td>
                    <button className="titleLink" onClick={() => open(t._id)}>
                      {t.title}
                    </button>
                    <small>
                      {t.category} · {date(t.createdAt)}
                    </small>
                  </td>
                  <td>
                    <Badge value={t.priority} />
                  </td>
                  <td>
                    <Badge value={t.status} />
                  </td>
                  <td>{t.assignedTo?.name ?? "Unassigned"}</td>
                  <td>
                    <Badge value={t.sla} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!visible.length && (
          <p className="empty">
            {tickets.length
              ? "No tickets match these filters."
              : "Your ticket queue is empty."}
          </p>
        )}
        <footer>
          {visible.length} of {tickets.length} tickets
        </footer>
      </section>
    </>
  );
}

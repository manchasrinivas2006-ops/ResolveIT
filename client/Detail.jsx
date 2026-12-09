import React, { useState } from "react";
import { Badge } from "./Queue.jsx";
import { date, label } from "./api.js";
export function Detail({ ticket: t, user, agents, update, busy }) {
  const [message, setMessage] = useState("");
  const next = {
    OPEN: "IN_PROGRESS",
    IN_PROGRESS: "RESOLVED",
    RESOLVED: "CLOSED",
  }[t.status];
  const canAdvance =
    next &&
    (user.role === "ADMIN" ||
      user.role === (next === "CLOSED" ? "EMPLOYEE" : "AGENT"));
  return (
    <div className="detail">
      <section className="panel pad">
        <div className="actions">
          <Badge value={t.priority} />
          <Badge value={t.status} />
        </div>
        <h2>{t.title}</h2>
        <p className="prose">{t.description}</p>
        <dl>
          {[
            ["Requester", t.createdBy.name],
            ["Assigned to", t.assignedTo?.name ?? "Unassigned"],
            ["Category", t.category],
            ["Impact / urgency", label(t.impact) + " / " + label(t.urgency)],
            ["Resolution deadline", date(t.dueAt)],
            ["SLA", label(t.sla)],
          ].map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {canAdvance && (
          <button
            disabled={busy}
            onClick={() => update("/status", "PATCH", { status: next })}
          >
            {
              {
                IN_PROGRESS: "Start work",
                RESOLVED: "Resolve ticket",
                CLOSED: "Close ticket",
              }[next]
            }
          </button>
        )}
        {user.role === "ADMIN" && (
          <label>
            Assign agent
            <select
              disabled={busy}
              value={t.assignedTo?._id ?? ""}
              onChange={(e) =>
                update("/assign", "PATCH", { agentId: e.target.value })
              }
            >
              <option value="" disabled>
                Select agent
              </option>
              {agents.map((a) => (
                <option value={a.id} key={a.id}>
                  {a.name} ({a.workload} active)
                </option>
              ))}
            </select>
          </label>
        )}
      </section>
      <div>
        <section className="panel pad">
          <h2>Activity</h2>
          {t.history.map((h) => (
            <p key={h._id}>
              <b>{label(h.status)}</b>
              <small>
                {h.actor} · {date(h.at)}
              </small>
            </p>
          ))}
        </section>
        <section className="panel pad">
          <h2>Comments</h2>
          {t.comments.map((c) => (
            <p className="prose" key={c._id}>
              <b>{c.author}</b>
              <small>{date(c.at)}</small>
              {c.message}
            </p>
          ))}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (await update("/comments", "POST", { message }))
                setMessage("");
            }}
          >
            <label>
              Add a comment
              <textarea
                required
                maxLength="1000"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>
            <button disabled={busy}>Post comment</button>
          </form>
        </section>
      </div>
    </div>
  );
}

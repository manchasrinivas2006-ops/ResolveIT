import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { api, label } from "./api.js";
import { Brand, Login, NewTicket } from "./Forms.jsx";
import { Queue } from "./Queue.jsx";
import { Detail } from "./Detail.jsx";
import "./style.css";

function Desk({ user, signOut }) {
  const [tickets, setTickets] = useState([]),
    [agents, setAgents] = useState([]);
  const [view, setView] = useState("queue"),
    [ticket, setTicket] = useState(null);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function refresh() {
    const rows = await api("/tickets");
    setTickets(rows);
    if (user.role === "ADMIN") setAgents(await api("/agents"));
  }
  async function run(action) {
    setBusy(true);
    setError("");
    try {
      await action();
      return true;
    } catch (err) {
      if (err.status === 401) signOut();
      else setError(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    run(refresh);
  }, []);
  function open(id) {
    return run(async () => {
      setTicket(await api("/tickets/" + id));
      setView("detail");
    });
  }
  function back() {
    setView("queue");
    run(refresh);
  }
  function update(path, method, body) {
    return run(async () => {
      setTicket(await api("/tickets/" + ticket._id + path, method, body));
      await refresh();
    });
  }
  const title = {
    queue: "Service overview",
    new: "New ticket",
    detail: "Ticket details",
  }[view];
  return (
    <>
      <header>
        <Brand />
        <span className="headerDesk">Service desk</span>
        <div className="identity">
          <span>
            {user.name}
            <small>{label(user.role)}</small>
          </span>
          <button
            className="quiet"
            onClick={() =>
              run(async () => {
                await api("/auth/logout", "POST");
                signOut();
              })
            }
          >
            Sign out
          </button>
        </div>
      </header>
      <main className="workspace">
        <div className="intro">
          <div>
            {view === "queue" ? (
              <small>WORKSPACE</small>
            ) : (
              <button className="link" onClick={back}>
                ← Back to queue
              </button>
            )}
            <h1>{title}</h1>
          </div>
          <div className="actions">
            {view !== "new" && (
              <button
                className="secondary"
                disabled={busy}
                onClick={() =>
                  view === "detail" ? open(ticket._id) : run(refresh)
                }
              >
                Refresh
              </button>
            )}
            {view === "queue" && user.role === "EMPLOYEE" && (
              <button
                onClick={() => {
                  setError("");
                  setView("new");
                }}
              >
                ＋ New ticket
              </button>
            )}
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        {view === "queue" && <Queue tickets={tickets} open={open} />}
        {view === "new" && (
          <NewTicket
            busy={busy}
            cancel={back}
            save={(data) =>
              run(async () => {
                setTicket(await api("/tickets", "POST", data));
                setView("detail");
                await refresh();
              })
            }
          />
        )}
        {view === "detail" && ticket && (
          <Detail
            key={ticket._id}
            ticket={ticket}
            user={user}
            agents={agents}
            update={update}
            busy={busy}
          />
        )}
      </main>
    </>
  );
}
function App() {
  const [user, setUser] = useState(undefined),
    [error, setError] = useState("");
  useEffect(() => {
    api("/auth/me")
      .then(setUser)
      .catch((e) => (e.status === 401 ? setUser(null) : setError(e.message)));
  }, []);
  if (error)
    return (
      <main className="pad" role="alert">
        {error} <button onClick={() => location.reload()}>Retry</button>
      </main>
    );
  if (user === undefined)
    return <main className="pad">Opening service desk…</main>;
  return user ? (
    <Desk user={user} signOut={() => setUser(null)} />
  ) : (
    <Login signedIn={setUser} />
  );
}
createRoot(document.getElementById("root")).render(<App />);

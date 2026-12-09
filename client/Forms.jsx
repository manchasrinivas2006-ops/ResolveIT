import React, { useState } from "react";
import { api, label } from "./api.js";
export function Brand() {
  return (
    <strong className="brand">
      <span className="mark" aria-hidden="true">
        R
      </span>
      ResolveIT
    </strong>
  );
}
export function Login({ signedIn }) {
  const [register, setRegister] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      signedIn(
        await api(
          "/auth/" + (register ? "register" : "login"),
          "POST",
          Object.fromEntries(new FormData(e.target)),
        ),
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login">
      <aside>
        <Brand />
        <div>
          <small>SERVICE DESK</small>
          <h1>
            IT support,
            <br />
            in one place.
          </h1>
          <p>
            Report an issue, follow its progress, and stay in touch with your
            support team.
          </p>
        </div>
      </aside>
      <form onSubmit={submit}>
        <h2>{register ? "Create an account" : "Sign in"}</h2>
        {register && (
          <label>
            Full name
            <input name="name" maxLength="80" required />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete={register ? "new-password" : "current-password"}
            minLength={register ? 8 : 1}
            required
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy}>
          {register ? "Create employee account" : "Sign in"}
        </button>
        <button
          type="button"
          className="link"
          onClick={() => {
            setRegister(!register);
            setError("");
          }}
        >
          {register ? "Back to sign in" : "Create an employee account"}
        </button>
      </form>
    </main>
  );
}
export function NewTicket({ save, cancel, busy }) {
  return (
    <form
      className="panel form"
      onSubmit={(e) => {
        e.preventDefault();
        save(Object.fromEntries(new FormData(e.target)));
      }}
    >
      <label>
        Title
        <input
          name="title"
          required
          maxLength="140"
          placeholder="Summarize the issue"
        />
      </label>
      <label>
        Description
        <textarea
          name="description"
          required
          maxLength="4000"
          rows="4"
          placeholder="What happened, and who is affected?"
        />
      </label>
      <label>
        Category
        <select name="category">
          {["Network", "Hardware", "Software", "Access", "Other"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <div className="pair">
        {["impact", "urgency"].map((key) => (
          <label key={key}>
            {label(key)}
            <select name={key} defaultValue="MEDIUM">
              {["LOW", "MEDIUM", "HIGH"].map((v) => (
                <option key={v} value={v}>
                  {label(v)}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <div className="actions">
        <button disabled={busy}>Submit ticket</button>
        <button type="button" className="secondary" onClick={cancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

"use client";

import { useEffect, useState } from "react";

const progressKey = "movie-queue:admin-setup";
const resumeDuration = 15 * 60 * 1000;

function loadProgress() {
  try {
    const progress = JSON.parse(localStorage.getItem(progressKey));
    if (progress?.expires > Date.now() && typeof progress.email === "string"
      && ["verify", "name"].includes(progress.stage)) return progress;
  } catch {
    // Setup can continue when browser storage is unavailable.
  }
  return null;
}

function saveProgress(stage, email) {
  try {
    if (stage) {
      localStorage.setItem(progressKey, JSON.stringify({ stage, email, expires: Date.now() + resumeDuration }));
    } else {
      localStorage.removeItem(progressKey);
    }
  } catch {
    // Setup can continue when browser storage is unavailable.
  }
}

export default function Setup() {
  const [stage, setStage] = useState("loading");
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/setup", { cache: "no-store" }).then(async response => {
      if (!response.ok) throw new Error();
      const { setupAvailable } = await response.json();
      const direct = new URLSearchParams(window.location.search).get("admin") === "1";
      const progress = setupAvailable ? loadProgress() : null;
      if (progress) setEmail(progress.email);
      else saveProgress(null);
      setStage(setupAvailable ? (progress?.stage ?? (direct ? "email" : "welcome")) : "closed");
    }).catch(() => setMessage("Setup could not load. Refresh to try again."));
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      let path, body, next;
      if (stage === "email") {
        path = "/api/auth/email-otp/send-verification-otp";
        body = { email: email.trim(), type: "sign-in" };
        next = "verify";
      } else if (stage === "verify") {
        path = "/api/auth/sign-in/email-otp";
        body = { email: email.trim(), otp: otp.trim() };
        next = "name";
      } else {
        path = "/api/setup";
        body = { code: code.trim(), displayName: name.trim() };
        next = "done";
      }
      const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        if (path === "/api/setup" && response.status === 401) {
          saveProgress(null);
          setStage("email");
        }
        if (path === "/api/setup" && response.status === 409) {
          saveProgress(null);
          setStage("closed");
        }
        throw new Error(typeof result.error === "string" ? result.error : result.message || "Unable to complete this step. Please try again.");
      }
      saveProgress(next === "done" ? null : next, email.trim());
      setStage(next);
      if (next === "name" || next === "done") setOtp("");
      if (next === "done") setCode("");
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  function restartEmail() {
    saveProgress(null);
    setOtp("");
    setMessage("");
    setStage("email");
  }

  return <main style={{ maxWidth: 480, margin: "3rem auto", padding: "0 1rem", fontFamily: "system-ui" }}>
    <h1>Shared Queue setup</h1>
    {stage === "welcome" && <button onClick={() => setStage("email")}>Set up as Admin</button>}
    {stage === "closed" && <p>The Shared Queue already has an Admin. <a href="/">Open the queue</a></p>}
    {stage === "done" && <p>Your Admin account is ready. <a href="/">Open the queue</a></p>}
    {["email", "verify", "name"].includes(stage) && <form onSubmit={submit} style={{ display: "grid", gap: 14 }}>
      {stage === "email" && <><label>Setup code <input required type="password" value={code} onChange={e => setCode(e.target.value)} /></label>
      <label>Email address <input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label></>}
      {stage === "verify" && <label>Code sent to {email} <input required inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={e => setOtp(e.target.value)} /></label>}
      {stage === "name" && <>
        <label>Setup code <input required type="password" value={code} onChange={e => setCode(e.target.value)} /></label>
        <label>Display name <input required maxLength={100} value={name} onChange={e => setName(e.target.value)} /></label>
      </>}
      <button disabled={busy}>{stage === "email" ? "Send email code" : stage === "verify" ? "Verify email" : "Finish Admin setup"}</button>
      {stage === "verify" && <button type="button" disabled={busy} onClick={restartEmail}>Request a new email code</button>}
      <a href="/" onClick={() => saveProgress(null)}>Exit setup</a>
    </form>}
    {message && <p role="alert">{message}</p>}
  </main>;
}

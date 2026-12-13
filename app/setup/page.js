"use client";

import { useEffect, useState } from "react";

import { loadProgress, saveProgress } from "../../lib/setup-progress.mjs";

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

  async function submit(event, resend = false) {
    event?.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      let path, body, next;
      if (stage === "email" || resend) {
        path = "/api/auth/email-otp/send-verification-otp";
        body = { email: email.trim(), type: "sign-in" };
        next = "verify";
      } else if (stage === "verify") {
        path = "/api/auth/sign-in/email-otp";
        body = { email: email.trim(), otp: otp.replace(/[\s-]/g, "") };
        if (!/^\d{6}$/.test(body.otp)) throw new Error("Enter the six-digit code from your latest email.");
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
          saveProgress("verify", email.trim());
          setStage("verify");
          throw new Error("Your verified session ended. Tap Send a new code to verify your email again.");
        }
        if (path === "/api/setup" && response.status === 409) {
          saveProgress(null);
          setStage("closed");
        }
        if (path === "/api/auth/sign-in/email-otp" && (response.status === 400 || response.status === 401 || response.status === 429)) {
          throw new Error("That email code could not be verified. Use the latest code or tap Send a new code.");
        }
        throw new Error(typeof result.error === "string" ? result.error : result.message || "Unable to complete this step. Please try again.");
      }
      saveProgress(next === "done" ? null : next, email.trim());
      setStage(next);
      setOtp("");
      if (resend) setMessage("New code sent. Use the code from the latest email.");
      if (next === "done") setCode("");
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  return <main style={{ maxWidth: 480, margin: "3rem auto", padding: "0 1rem", fontFamily: "system-ui" }}>
    <h1>Shared Queue setup</h1>
    {stage === "welcome" && <button onClick={() => setStage("email")}>Set up as Admin</button>}
    {stage === "closed" && <p>The Shared Queue already has an Admin. <a href="/">Open the queue</a></p>}
    {stage === "done" && <p>Your Admin account is ready. <a href="/">Open the queue</a></p>}
    {["email", "verify", "name"].includes(stage) && <form key={stage} autoComplete="off" onSubmit={event => submit(event)} style={{ display: "grid", gap: 14 }}>
      {stage === "email" && <><label>Setup code <input required type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} value={code} onChange={e => setCode(e.target.value)} /></label>
      <label>Email address <input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label></>}
      {stage === "verify" && <>
        <p>Check your email at <strong>{email}</strong>. Return to this browser and enter the six-digit code from the latest email.</p>
        <label>Email verification code <input required type="text" inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={e => setOtp(e.target.value)} /></label>
      </>}
      {stage === "name" && <>
        <label>Setup code <input required type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} value={code} onChange={e => setCode(e.target.value)} /></label>
        <label>Display name <input required maxLength={100} value={name} onChange={e => setName(e.target.value)} /></label>
      </>}
      <button disabled={busy}>{stage === "email" ? "Send email code" : stage === "verify" ? "Verify email" : "Finish Admin setup"}</button>
      {stage === "verify" && <button type="button" disabled={busy} onClick={() => submit(null, true)}>Send a new code</button>}
      <a href="/" onClick={() => saveProgress(null)}>Exit setup</a>
    </form>}
    {message && <p role="alert">{message}</p>}
  </main>;
}

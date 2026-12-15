"use client";

import { useEffect, useState } from "react";

const control = { fontSize: 16, padding: 10, borderRadius: 8, border: "1px solid #bbc7d0", background: "white", color: "#124677" };
const row = { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBlock: 12 };
const panel = { background: "#eff5fa", borderRadius: 12, padding: 16, marginBlock: 12 };
const labels = { viewer: "Read-Only", editor: "Editor", admin: "Admin" };

async function request(path, body) {
  const response = await fetch(path, body ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
  } : { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || data.message || "Please try again.");
  return data;
}

function Role({ value, change }) {
  return <select aria-label="Access level" style={control} value={value} onChange={e => change(e.target.value)}>
    <option value="viewer">Read-Only</option>
    <option value="editor">Editor</option>
  </select>;
}

function invitationLink(token) {
  const url = new URL("/", window.location.origin);
  url.searchParams.set("invite", token);
  return url.href;
}

function draftLink(address, token) {
  const subject = "Movie TV Queue member invitation";
  return "mailto:" + encodeURIComponent(address) + "?" +
    new URLSearchParams({ subject, body: "Join Movie & TV Queue using your invited email address.\n\n" +
      invitationLink(token) }).toString().replaceAll("+", "%20");
}

function sendHistory(item) {
  const times = item.sent_at || [];
  if (!times.length) return "Pending send confirmation";
  return times.map((time, index) => (index ? "Resend" : "Send") +
    " confirmed " + new Date(time).toLocaleString()).join(" · ");
}

export function AdminPanel() {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("viewer");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function update(action, target, access, token) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (action) {
        const result = await request("/api/members", { action, target, role: access, token });
        if (action === "transfer") return window.location.reload();
        if (action === "invite") {
          setEmail("");
          setMessage("Invitation added. Send the email draft, then confirm the send here.");
          window.location.href = draftLink(target.trim(), result.invitation.token);
        } else {
          setMessage(action === "sent" ? "Send confirmation recorded." : "Access updated.");
        }
      }
      setList(await request("/api/members"));
    } catch (error) {
      setMessage(error.message);
    } finally { setBusy(false); }
  }

  async function share(address, token) {
    const url = invitationLink(token);
    const text = "Join Movie & TV Queue. Open the link and sign in with " + address + ".";
    try {
      if (navigator.share) await navigator.share({ text, url });
      else {
        await navigator.clipboard.writeText(text + " " + url);
        setMessage("Invitation copied. Paste it into your message.");
      }
    } catch (error) {
      if (error.name !== "AbortError") setMessage(text + " " + url);
    }
  }

  return <>
    <div style={row}>
      <strong role="status">Signed in as Admin</strong>
      <button style={control} aria-expanded={open} onClick={() => {
        if (!open) update();
        setOpen(!open);
      }}>⚙ {open ? "Close" : "Manage members"}</button>
    </div>
    {open && <section style={panel}>
      <h2 style={{ marginTop: 0 }}>Manage members</h2>
      <form style={row} onSubmit={e => { e.preventDefault(); update("invite", email, role); }}>
        <input required type="email" aria-label="Guest email" placeholder="Guest email" style={{ ...control, minWidth: 0, flex: "1 1 210px" }}
          value={email} onChange={e => setEmail(e.target.value)} />
        <Role value={role} change={setRole} />
        <button style={control} disabled={busy}>Add member and open email draft</button>
      </form>
      <p>Read-Only members can browse and search. Editors can also add and remove titles and manage comments.</p>
      <p>Send the draft in Mail and then confirm it here. Only the invited email address can accept the invitation.</p>
      <div role="status">{busy ? "Updating…" : message}</div>
      {list?.invitations.length > 0 && <h3>Pending invitations</h3>}
      {list?.invitations.map(item => <div key={item.email} style={row}>
        <span style={{ overflowWrap: "anywhere" }}>{item.email} · {labels[item.role]} · {item.expired ? "Expired" : "Expires " + new Date(item.expires_at).toLocaleDateString()} · {sendHistory(item)}</span>
        <a style={control} href={draftLink(item.email, item.token)}
          onClick={() => setMessage("Send the email draft, then confirm the send here.")}>
          {item.sent_at.length ? "Resend invitation" : "Open email draft"}</a>
        <button style={control} onClick={() => share(item.email, item.token)}>Share or copy link</button>
        <button style={control} disabled={busy} onClick={() => update("sent", item.email, null, item.token)}>
          {item.sent_at.length ? "Confirm resend" : "Confirm sent"}</button>
        <button style={control} disabled={busy} onClick={() => {
          if (confirm("Cancel the invitation for " + item.email + "?")) update("cancel", item.email, null, item.token);
        }}>Cancel invitation</button>
      </div>)}
      {list && <h3>Members</h3>}
      {list?.members.map(item => <div key={item.id} style={row}>
        <span style={{ overflowWrap: "anywhere" }}><strong>{item.name}</strong> {item.email}{item.accepted_at && <> · First signed in {new Date(item.accepted_at).toLocaleString()} · {sendHistory(item)}</>}</span>
        {item.role === "admin" ? "Admin" : <>
          <Role value={item.role} change={value => update("change", item.id, value)} />
          <button style={control} disabled={busy} onClick={() => {
            if (confirm("Revoke access for " + item.email + "?")) update("revoke", item.id);
          }}>Revoke access</button>
          <button style={control} disabled={busy} onClick={() => {
            if (confirm("Make " + item.email + " the only Admin? You will become an Editor.")) update("transfer", item.id);
          }}>Transfer Admin</button>
        </>}
      </div>)}
    </section>}
  </>;
}

export function SignIn({ suggestedName, verified, invitation }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState(suggestedName);
  const [step, setStep] = useState(verified ? "join" : "email");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (verified) return;
    const pending = localStorage.getItem("queuePendingEmail");
    if (pending) { setEmail(pending); setStep("code"); }
  }, [verified]);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (step === "email") {
        await request("/api/auth/email-otp/send-verification-otp", { email: email.trim(), type: "sign-in" });
        localStorage.setItem("queuePendingEmail", email.trim());
        setStep("code");
      } else {
        if (step === "code") {
          await request("/api/auth/sign-in/email-otp", { email: email.trim(), otp: code.trim() });
          localStorage.removeItem("queuePendingEmail");
        } else {
          await request("/api/members", { action: "join", target: name, token: invitation });
        }
        if (step === "join") window.location.replace("/");
        else window.location.reload();
      }
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  return <section style={panel}>
    <h2>{step === "join" ? "Accept invitation" : "Member sign-in"}</h2>
    {step === "code" && <p>Check {email} for the six-digit code. Return here to enter it.</p>}
    <form style={row} onSubmit={submit}>
      {step === "email" && <label>Email address <input style={control} required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>}
      {step === "code" && <label>Email verification code <input style={control} required inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" value={code} onChange={e => setCode(e.target.value)} /></label>}
      {step === "join" && invitation && <label>Display name <input style={control} required maxLength={100} value={name} onChange={e => setName(e.target.value)} /></label>}
      {step === "join" && !invitation && <p>Open your invitation email and follow its link to join.</p>}
      {(step !== "join" || invitation) && <button style={control} disabled={busy}>{step === "email" ? "Send email code" : step === "code" ? "Verify email" : "Join queue"}</button>}
    </form>
    {step !== "email" && <button style={control} disabled={busy} onClick={() => {
      localStorage.removeItem("queuePendingEmail");
      setCode("");
      setStep("email");
      setMessage("");
    }}>Use another email or request a new code</button>}
    <p role="status">{message}</p>
  </section>;
}

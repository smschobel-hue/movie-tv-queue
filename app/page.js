/* v1.0.0-rc.5 — Lock queue controls until first Admin setup completes. */
/* v1.0.0-rc.4 — Compact queue and optional comments (ENH-001–010). */
/* v1.0.0-rc.3 — 2026-11-02: approved ratings, diagnostics, enrichment and custom icons. */
/*
 * Movie & TV Queue — v1.0.0-rc.2 — 2026-10-30
 * Release history (newest first):
 * v1.0.0-rc.2 — 2026-10-30: approved permanent history, saved-title search, no watched status.
 * v1.0.0-rc.1: Complete replacement; SRS traceability in REQUIREMENTS.md.
 * 2026-10-29: Original two-file replacement ZIP; unversioned, no embedded history.
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AdminPanel, SignIn } from "./members";
import { flushSync } from "react-dom";
import { loadProgress } from "../lib/setup-progress.mjs";

const searchWarningColor = "#b91c1c";
const buildTimestamp = process.env.NEXT_PUBLIC_BUILD_TIMESTAMP;
const buildDate = buildTimestamp && new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/New_York",
}).format(new Date(buildTimestamp));

function placeCaret(input) {
  if (!input) return;
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}

export default function Home() {
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [expandedId, setExpandedId] = useState(null);
  const [titleDetails, setTitleDetails] = useState(null);
  const [commentDraft, setCommentDraft] = useState(null);
  const focusCommentEditor = useCallback((editor) => {
    if (!editor) return;
    editor.focus();
    const end = editor.value.length;
    editor.setSelectionRange(end, end);
  }, []);
  const [commentStatus, setCommentStatus] = useState("");
  const [queue, setQueue] = useState([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [savedSearch, setSavedSearch] = useState("");
  const savedSearchInput = useRef(null);
  const [matches, setMatches] = useState([]);
  const nameEdited = useRef(false);
  const nameInput = useRef(null);
  const titleInput = useRef(null);
  const [profileReady, setProfileReady] = useState(false);
  const [role, setRole] = useState("checking");
  const canEdit = role === "admin" || role === "editor";
  const [canEnterTitle, setCanEnterTitle] = useState(false);
  const [savingFirstName, setSavingFirstName] = useState(false);
  const savedName = useRef(null);
  const [nameRequired, setNameRequired] = useState(false);
  const [nameStatus, setNameStatus] = useState("");
  const [setupStatus, setSetupStatus] = useState("checking");
  const [resumeSetup, setResumeSetup] = useState(false);
  const [showInstallPrompt, setShowInstallPrompt] = useState(false);
  const [invitation, setInvitation] = useState(null);
  const [invitationStatus, setInvitationStatus] = useState("checking");

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("invite");
    if (token === null) return;
    setInvitation(token);
    const controller = new AbortController();
    fetch("/api/members?invite=" + encodeURIComponent(token), { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error("Could not check the invitation");
        const { valid } = await response.json();
        setInvitationStatus(valid ? "valid" : "invalid");
      })
      .catch(() => {
        if (!controller.signal.aborted) setInvitationStatus("error");
      });
    return () => controller.abort();
  }, []);


  useEffect(() => {
    const isAppleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent)
      || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isInstalled = navigator.standalone === true
      || window.matchMedia("(display-mode: standalone)").matches;
    setShowInstallPrompt(isAppleMobile && !isInstalled);
  }, []);

  useEffect(() => {
    if (setupStatus !== "complete") return;
    let active = true;
    fetch("/api/profile", { cache: "no-store", signal: AbortSignal.timeout(10000) }).then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load your name");
      if (!active) return;
      savedName.current ??= data.name || "";
      if (savedName.current) setCanEnterTitle(true);
      if (!nameEdited.current) {
        setName(savedName.current);
        if (savedName.current) setNameRequired(false);
      }
    }).catch(() => {
      if (active) setNameStatus("Unable to load your saved name. Enter your name to continue.");
    }).finally(() => {
      if (active) setProfileReady(true);
    });
    loadQueue();
    const refresh = () => { if (document.visibilityState === "visible") loadQueue(); };
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => { active = false; clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [setupStatus]);

  useEffect(() => {
    const controller = new AbortController();

    async function checkSetup() {
      try {
        const response = await fetch("/api/setup", {
          cache: "no-store",
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
        });
        if (!response.ok) throw new Error("Unable to check Admin setup");
        const { setupAvailable } = await response.json();
        if (typeof setupAvailable !== "boolean") throw new Error("Invalid Admin setup status");
        if (!controller.signal.aborted) {
          setResumeSetup(setupAvailable && Boolean(loadProgress()));
          setSetupStatus(setupAvailable ? "required" : "complete");
        }
      } catch {
        if (!controller.signal.aborted) setSetupStatus("error");
      }
    }

    checkSetup();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (expandedId === null) return;
    let active = true;
    fetch(`/api/queue?overview=${encodeURIComponent(expandedId)}`, { signal: AbortSignal.timeout(15000) })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load the summary");
        const details = await response.json();
        if (active) setTitleDetails(details);
      })
      .catch(() => { if (active) setTitleDetails({ overview: "Unable to load the summary." }); });
    return () => { active = false; };
  }, [expandedId]);

  useEffect(() => {
    if (!profileReady || !canEdit) return;
    if (!canEnterTitle) {
      if (!document.activeElement || document.activeElement === document.body) placeCaret(nameInput.current);
    } else if (!title && (!document.activeElement || document.activeElement === document.body
      || nameInput.current?.form?.contains(document.activeElement))) {
      placeCaret(titleInput.current);
    }
  }, [profileReady, canEnterTitle, canEdit]);

  async function saveName() {
    const enteredName = name.trim();
    if (!enteredName) return setNameStatus("Enter your name.");
    try {
      const response = await fetch("/api/profile", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: enteredName }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save name");
      savedName.current = enteredName;
      setCanEnterTitle(true);
      setNameStatus("Name saved.");
      return true;
    } catch (error) {
      setNameStatus(error.message);
      return false;
    }
  }

  async function loadQueue() {
    try {
      const response = await fetch("/api/queue", { cache: "no-store" });
      const data = await response.json();
      if (response.status === 401 || response.status === 403) {
        setQueue([]);
        setRole(response.status === 401 ? "guest" : "unassigned");
        return;
      }
      if (!response.ok) throw new Error(data.error || "Unable to load queue");
      setRole(response.headers.get("X-Queue-Role"));
      setQueue(Array.isArray(data) ? data : data.items || []);
    } catch (error) {
      console.error(error);
      setRole("error");
      setMessage(error.message || "Unable to load the shared queue.");
    }
  }

  function handleNameChange(event) {
    nameEdited.current = true;
    setName(event.target.value);
    setNameRequired(false);
    setNameStatus("");
  }

  function openEntry(id) {
    setExpandedId(id);
    setTitleDetails(null);
    setCommentDraft(null);
    setCommentStatus("");
  }

  function clearSavedSearch() {
    setSavedSearch("");
    openEntry(null);
    savedSearchInput.current?.focus();
  }

  async function saveComment(item, value, commentId) {
    const isNew = commentId === undefined;
    if (isNew && (!name.trim() || !value.trim())) {
      setCommentStatus("Enter your name and a comment.");
      return;
    }
    setLoading(true);
    setCommentStatus("");
    try {
      const response = await fetch("/api/queue", {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isNew
          ? { queueId: String(item.id), author: name.trim(), comment: value }
          : { id: String(item.id), commentId: commentId ?? undefined, comment: value }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save the comment");
      setCommentDraft(null);
      await loadQueue();
      setCommentStatus(data.comment ? "Comment saved." : "Comment cleared.");
    } catch (error) {
      setCommentStatus(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function removeTitle(item) {
    if (!window.confirm(`Remove "${item.title}" from everyone's queue?`)) return;
    setLoading(true);
    setMessage("");
    try {
      const response = await fetch("/api/queue", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: String(item.id) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update title");
      await loadQueue();
      openEntry(null);
      setMessage("Title removed.");
    } catch (error) { setMessage(error.message); }
    finally { setLoading(false); }
  }

  function setSearchWarning(text) {
    setMessage({ text });
  }

  async function sendRequest(payload) {
    setLoading(true);
    setMessage("");
    try {
      if (payload.addedBy !== savedName.current && !await saveName()) return;
      const response = await fetch("/api/queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (response.status === 409) {
        const row = Number.isInteger(data.position) ? ` (row #${data.position})` : "";
        setSearchWarning(`${data.error || "This title is already in the queue"}${row}.`);
        return;
      }
      if (!response.ok) throw new Error(data.error || "Unable to add title");
      if (data.needsSelection) {
        setMatches(data.matches || []);
        if (!data.matches?.length) setSearchWarning("No matches found.");
        return;
      }
      setMatches([]);
      setTitle("");
      setComment("");
      setSavedSearch("");
      openEntry(null);
      setMessage("Added successfully.");
      await loadQueue();
    } catch (error) {
      console.error(error);
      setSearchWarning(error.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  function promptForName() {
    setMessage("");
    setNameStatus("");
    setNameRequired(true);
    nameInput.current?.focus();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (savingFirstName) return;
    const enteredName = name.trim();
    if (!enteredName) return promptForName();
    if (!canEnterTitle) {
      // Safari needs the editable field focused during the submit gesture.
      flushSync(() => setSavingFirstName(true));
      if (!title) placeCaret(titleInput.current);
      if (!await saveName()) placeCaret(nameInput.current);
      setSavingFirstName(false);
      return;
    }
    if (!title.trim()) return setSearchWarning("Please enter a movie or TV series title.");
    setMatches([]);
    await sendRequest({ title: title.trim(), addedBy: enteredName, comment });
  }

  function chooseMatch(match) {
    if (!name.trim()) return promptForName();
    sendRequest({
      title: match.title,
      comment,
      addedBy: name.trim(),
      tmdbId: match.tmdbId,
      mediaType: match.mediaType,
    });
  }

  const savedSearchTerm = savedSearch.trim().toLocaleLowerCase();
  const filteredQueue = queue.filter((item) => item.title.toLocaleLowerCase().includes(savedSearchTerm));
  const hasSearchMatches = Boolean(savedSearchTerm && filteredQueue.length);
  const displayedQueue = hasSearchMatches ? filteredQueue : queue;
  const inputStyle = { width: "100%", boxSizing: "border-box", padding: 8, fontSize: 16 };
  const buttonStyle = { padding: "12px 20px", fontSize: 16, cursor: "pointer" };
  const entryActionStyle = { ...buttonStyle, padding: "5px 9px", fontSize: 14 };
  const field = (item, snake, camel) => item[snake] ?? item[camel] ?? null;
  const showValue = (value) => value === null || value === undefined || value === "" ? "Not available" : value;

  const locked = setupStatus !== "complete";
  const entryForm = (
    <form onSubmit={locked ? undefined : handleSubmit} style={{ display: "grid", gap: 5 }}>
      <label htmlFor="media-title"><strong>Movie or TV series</strong></label>
      <input id="media-title" ref={titleInput} disabled={locked || (!canEnterTitle && !savingFirstName)} type="text" value={title} onChange={(event) => { setTitle(event.target.value); setMatches([]); }} placeholder="Enter title" maxLength={250} style={inputStyle} />
      <label htmlFor="entry-comment"><strong>Comment (optional)</strong></label>
      <textarea id="entry-comment" disabled={locked || !canEnterTitle} value={comment} onChange={(event) => setComment(event.target.value)} maxLength={500} rows={2} style={inputStyle} />
      {!locked && !canEnterTitle && <div>Enter your name and save it to start adding titles.</div>}
      <label htmlFor="user-name"><strong>Your name</strong></label>
      <input id="user-name" ref={nameInput} disabled={locked} aria-invalid={nameRequired || undefined}
        aria-describedby={nameRequired ? "name-required" : undefined} type="text" value={name} onChange={handleNameChange} placeholder="Enter your name" maxLength={100} style={inputStyle} />
      {nameRequired && <div id="name-required" role="alert" style={{ color: searchWarningColor }}>
        Enter your name to continue.
      </div>}
      <div style={{ display: "flex", flexWrap: "wrap" }}>
        <button type="submit" disabled={locked || loading || savingFirstName} style={buttonStyle}>{loading || savingFirstName ? "Working..." : canEnterTitle ? "Search" : "Save name"}</button>
        {!locked && canEnterTitle && <button type="button" disabled={loading} onClick={saveName} style={buttonStyle}>Save name</button>}
      </div>
      {nameStatus && <div role="status">{nameStatus}</div>}
    </form>
  );

  const installPrompt = showInstallPrompt && (
    <p>Tap <svg aria-label="Share icon" role="img" width="18" height="20" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.7" style={{ verticalAlign: "middle" }}>
      <path d="M8 7h-4v15h16V7h-4M12 16V2m-4 4 4-4 4 4" />
    </svg> <strong>Share</strong>, then <strong>Add to Home Screen</strong>.
      If the option is missing, open in <svg aria-label="Safari compass icon" role="img" width="20" height="20"
        viewBox="0 0 24 24" style={{ verticalAlign: "middle" }}>
        <circle cx="12" cy="12" r="10" fill="#1677d2" />
        <path d="m7 17 3-7 4 4Z" fill="white" /><path d="m17 7-3 7-4-4Z" fill="#ff443b" />
      </svg> <strong>Safari</strong> and try again. Turn on{" "}
      <strong>Open as Web App</strong>, tap <strong>Add</strong>, and open the new icon.</p>
  );

  if (invitation !== null && invitationStatus !== "valid") {
    return <main style={{ maxWidth: 640, margin: "0 auto", padding: 20, fontFamily: "Arial, sans-serif" }}>
      <h1>Movie &amp; TV Queue</h1>
      <p role="status">{invitationStatus === "checking" ? "Checking invitation…"
        : invitationStatus === "invalid" ? "This invitation is invalid, expired, canceled, or already used. Ask your Admin for a new link."
        : "Could not check this invitation. Reload to try again."}</p>
    </main>;
  }

  if (!locked && !canEdit && role !== "viewer") {
    return <main style={{ maxWidth: 640, margin: "0 auto", padding: 20, fontFamily: "Arial, sans-serif" }}>
      <h1>Movie &amp; TV Queue</h1>
      {role === "error" ? <p>Queue unavailable. <a href="/">Try again</a></p>
        : role === "checking" || !profileReady ? <p>Checking membership…</p>
        : <>{!invitation && installPrompt}<SignIn suggestedName={name} verified={role === "unassigned"} invitation={invitation} /></>}
    </main>;
  }

  if (locked) {
    return (
      <main style={{ maxWidth: 900, margin: "0 auto", padding: "30px 20px", fontFamily: "Arial, sans-serif" }}>
        <h1>Movie &amp; TV Queue</h1>
        {setupStatus === "required" && <>
          {installPrompt || (
            <p><a href="/setup?admin=1">{resumeSetup ? "Continue Admin setup" : "Set up as Admin"}</a></p>
          )}
          <p>The queue is locked until Admin setup is complete.</p>
        </>}
        {setupStatus === "checking" && <p role="status">Checking Admin setup…</p>}
        {setupStatus === "error" && <p role="alert">Could not check Admin setup. <a href="/">Try again</a></p>}
        <section aria-label="Title entry" style={{ background: "#e9e9e9", color: "#555", padding: 12, borderRadius: 10 }}>
          {entryForm}
        </section>
      </main>
    );
  }

  return (
    <main style={{ maxWidth: 900, margin: "0 auto", padding: "30px 20px", fontFamily: "Arial, sans-serif" }}>
      <h1>Movie &amp; TV Queue</h1>
      {role === "admin" && <AdminPanel />}
      {role === "editor" && <p>Signed in as Editor</p>}
      {role === "viewer" && <p>Read-Only access</p>}
      {installPrompt}
      {canEdit && <>
      <p>Add a movie or TV series to our shared watch list.</p>
      <section style={{ background: "#f5f5f5", padding: 12, borderRadius: 10, marginBottom: 16 }}>
        {entryForm}
        {message && <p role="status" style={{ fontWeight: "bold", color: message.text ? searchWarningColor : undefined }}>
          {message.text ?? message}
        </p>}
        {matches.length > 0 && (
          <div style={{ marginTop: 18 }}>
            <h2 style={{ fontSize: 20 }}>Choose the correct title</h2>
            <p>Confirm the movie or TV series before adding it.</p>
            {matches.map((match) => (
              <div key={`${match.mediaType}-${match.tmdbId}`} style={{ background: "white", padding: 12, marginBottom: 10, borderRadius: 8, border: "1px solid #ddd" }}>
                <strong>{match.title} {match.year ? `(${match.year})` : ""}</strong>
                <div>{match.mediaType === "tv" ? "TV series" : "Movie"}</div>
                {match.overview && <p style={{ margin: "8px 0" }}>{match.overview}</p>}
                <button type="button" disabled={loading} onClick={() => chooseMatch(match)} style={buttonStyle}>Add this title</button>
              </div>
            ))}
          </div>
        )}
      </section>
      </>}
      <h2>Queue</h2>
      <p>Titles remain until a user removes them. Removals apply to everyone. The list refreshes every 30 seconds.</p>
      <label htmlFor="saved-search" style={{ display: "block", fontWeight: "bold", marginBottom: 6 }}>Search saved titles</label>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input id="saved-search" ref={savedSearchInput} type="search" disabled={loading} value={savedSearch}
          onChange={(event) => { setSavedSearch(event.target.value); openEntry(null); }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && savedSearch) {
              event.preventDefault();
              clearSavedSearch();
            }
          }}
          placeholder="Find a title in the entire queue" style={{ ...inputStyle, flex: "1 1 180px" }} />
        {savedSearch && <button type="button" disabled={loading} onClick={clearSavedSearch} style={entryActionStyle}>Back to full queue</button>}
      </div>
      <p role="status">
        {savedSearchTerm && !hasSearchMatches && <span style={{ color: searchWarningColor }}>No saved titles match your search. </span>}
        {displayedQueue.length} {hasSearchMatches ? "matching" : "saved"} {displayedQueue.length === 1 ? "title" : "titles"}.
      </p>
      {displayedQueue.length === 0 ? <p>No titles have been added yet.</p> : displayedQueue.map((item, index) => {
        const year = field(item, "release_year", "year");
        const cast = field(item, "cast_members", "cast");
        const imdb = field(item, "imdb_rating", "imdbRating");
        const rt = field(item, "rotten_tomatoes_rating", "rottenTomatoesRating");
        const tmdbScore = Number(item.tmdb_rating);
        const tmdbVotes = Number(item.tmdb_vote_count);
        const hasTmdbRating = item.tmdb_rating != null && Number.isFinite(tmdbScore)
          && tmdbScore >= 0 && tmdbScore <= 10 && Number.isSafeInteger(tmdbVotes) && tmdbVotes > 0;
        const ratings = [
          imdb == null || imdb === "" ? null : `IMDb ${imdb}`,
          rt == null || rt === "" ? null : `RT ${rt}%`,
          hasTmdbRating ? `TMDB ${tmdbScore.toFixed(1)}` : null,
        ].filter(Boolean).join(" · ");
        const isExpanded = expandedId === item.id;
        const detailsId = `queue-details-${item.id}`;
        return (
          <article key={item.id} style={{ borderBottom: "1px solid #ddd" }}>
            <h3 style={{ margin: 0 }}>
              <button type="button" aria-expanded={isExpanded} aria-controls={detailsId}
                disabled={loading} onClick={() => openEntry(isExpanded ? null : item.id)}
                style={{ width: "100%", minHeight: 44, padding: "5px 6px", border: 0, background: "transparent", color: "inherit", textAlign: "left", font: "inherit", fontSize: 16, overflowWrap: "anywhere", cursor: "pointer" }}>
                {!hasSearchMatches && `${index + 1}. `}{item.title}{year ? ` (${year})` : ""}
              </button>
            </h3>
            <div id={detailsId} hidden={!isExpanded}>
              {isExpanded && <div style={{ paddingInline: 6, lineHeight: 1.35 }}>
                <p style={{ margin: 0 }} aria-live="polite"><strong>Summary:</strong> {titleDetails === null ? "Loading…" : titleDetails.overview || "No summary available."}</p>
                {ratings && <div><strong>Ratings:</strong> {ratings}</div>}
                <div><strong>Type:</strong> {showValue(item.type)}
                  {titleDetails?.contentRating && <> · <strong>Content rating:</strong> {titleDetails.contentRating}</>}
                </div>
                <div><strong>Streaming (US subscription):</strong> {showValue(field(item, "streaming_service", "streamingService"))}</div>
                <div><strong>Cast:</strong> {showValue(Array.isArray(cast) ? cast.join(", ") : cast)}</div>
                <div>
                  <strong>Added by:</strong> {showValue(field(item, "added_by", "addedBy"))}
                  {item.created_at && ` · ${new Date(item.created_at).toLocaleString()}`}
                </div>
                <div><strong>Comments:</strong></div>
                {[...(item.comments ?? []), ...(item.comment ? [{ id: null, comment: item.comment }] : [])].map((entry) => (
                  <div key={entry.id ?? "legacy"} style={{ marginInlineStart: 16, overflowWrap: "anywhere" }}>
                    <strong style={{ fontFamily: "system-ui, sans-serif", fontWeight: 500, color: "#36536B" }}>{entry.author || "Comment"}</strong>
                    {entry.created_at && <> · <time dateTime={entry.created_at}>{new Date(entry.created_at).toLocaleString()}</time></>}
                    {": "}<span style={{ whiteSpace: "pre-wrap" }}>{entry.comment}</span>
                    {canEdit && commentDraft === null && (
                      <div style={{ display: "flex", columnGap: 4 }}>
                        <button type="button" aria-label="Edit comment" disabled={loading} style={entryActionStyle}
                          onClick={() => { setCommentDraft({ id: entry.id, value: entry.comment }); setCommentStatus(""); }}>Edit</button>
                        <button type="button" aria-label="Remove comment" disabled={loading} style={entryActionStyle}
                          onClick={() => saveComment(item, "", entry.id)}>Remove</button>
                      </div>
                    )}
                  </div>
                ))}
                {canEdit && commentDraft !== null && (
                  <form onSubmit={(event) => { event.preventDefault(); saveComment(item, commentDraft.value, commentDraft.id); }} style={{ display: "grid" }}>
                    <label htmlFor="saved-comment"><strong>Comment (optional)</strong></label>
                    <textarea id="saved-comment" ref={focusCommentEditor} value={commentDraft.value} onChange={(event) => setCommentDraft({ ...commentDraft, value: event.target.value })}
                      maxLength={500} rows={2} disabled={loading} style={inputStyle} />
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button type="submit" disabled={loading} style={entryActionStyle}>Save comment</button>
                      <button type="button" disabled={loading} onClick={() => { setCommentDraft(null); setCommentStatus(""); }} style={entryActionStyle}>Cancel</button>
                    </div>
                  </form>
                )}
                {commentStatus && <div role="status">{commentStatus}</div>}
                <div style={{ display: "flex", flexWrap: "wrap" }}>
                  {canEdit && commentDraft === null && (
                    <button type="button" disabled={loading} style={entryActionStyle}
                      onClick={() => { setCommentDraft({ value: "" }); setCommentStatus(""); }}>
                      Add comment
                    </button>
                  )}
                  {canEdit && commentDraft === null && (
                    <button type="button" disabled={loading} onClick={() => removeTitle(item)} style={{ ...entryActionStyle, marginInlineStart: "auto" }}>Remove title</button>
                  )}
                </div>
              </div>}
            </div>
          </article>
        );
      })}
      <footer><p>Movie &amp; TV Queue v1.0.0-rc.5{buildDate && <> · Built <time dateTime={buildTimestamp}>{buildDate} ET</time></>}</p>
        <p>Movie data: TMDB. Streaming availability: JustWatch via TMDB. IMDb &amp; Rotten Tomatoes ratings: OMDb. TMDB rating: TMDB.</p>
      </footer>
    </main>
  );
}

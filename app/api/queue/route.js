import { currentMember, denyAccess } from "../../../lib/member";
/* v1.0.0-rc.4 — Optional queue comments (ENH-002). */
/* v1.0.0-rc.3 — 2026-11-02: approved ratings, diagnostics, enrichment and custom icons. */
/*
 * Movie & TV Queue — v1.0.0-rc.2 — 2026-10-30
 * Release history (newest first):
 * v1.0.0-rc.2 — 2026-10-30: approved permanent history, saved-title search, no watched status.
 * v1.0.0-rc.1: Complete replacement; SRS traceability in REQUIREMENTS.md.
 * 2026-10-29: Original two-file replacement ZIP; unversioned, no embedded history.
 */
import { sql } from "../../../lib/db";
import { omdbRatings, tmdbRatings } from "../../../lib/ratings.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TMDB_BASE = "https://api.themoviedb.org/3";

function isValidComment(comment) {
  return typeof comment === "string" && comment.length <= 500;
}

function errorResponse(message, status) {
  return Response.json({ error: message }, { status });
}

async function tmdb(path, params = {}) {
  const token = process.env.TMDB_READ_ACCESS_TOKEN;
  if (!token) throw new Error("TMDB_READ_ACCESS_TOKEN is not configured");
  const url = new URL(`${TMDB_BASE}${path}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, accept: "application/json" },
    cache: "no-store", signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error(`TMDb request failed (${response.status})`);
  return response.json();
}

function normalizeMatch(item) {
  const type = item.media_type;
  const date = type === "movie" ? item.release_date : item.first_air_date;
  return {
    tmdbId: item.id,
    mediaType: type,
    title: type === "movie" ? item.title : item.name,
    year: date ? Number(date.slice(0, 4)) || null : null,
    overview: item.overview || "",
  };
}

async function searchMatches(title) {
  const data = await tmdb("/search/multi", { query: title, include_adult: "false" });
  return (data.results || [])
    .filter((item) => (item.media_type === "movie" || item.media_type === "tv") && item.id)
    .map(normalizeMatch)
    .slice(0, 12);
}

function usContentRating(details, mediaType) {
  if (mediaType === "tv") {
    return details.content_ratings?.results?.find(
      (entry) => entry.iso_3166_1 === "US" && entry.rating?.trim()
    )?.rating.trim() || null;
  }

  const releases = details.release_dates?.results?.find(
    (entry) => entry.iso_3166_1 === "US"
  )?.release_dates ?? [];
  const certified = releases.filter((release) => release.certification?.trim());
  // Prefer the standard theatrical cut, then a limited theatrical release.
  const release = certified.find((entry) => entry.type === 3)
    ?? certified.find((entry) => entry.type === 2)
    ?? certified[0];
  return release?.certification.trim() || null;
}

async function loadOverview(id) {
  if (!/^[1-9]\d{0,18}$/.test(id)) return errorResponse("Invalid title ID", 400);
  try {
    const [entry] = await sql`SELECT tmdb_id, media_type FROM queue WHERE id = ${id}`;
    if (!entry) return errorResponse("Title not found", 404);
    if (!entry.tmdb_id || !["movie", "tv"].includes(entry.media_type)) {
      return Response.json({ overview: null, contentRating: null });
    }
    const details = await tmdb(`/${entry.media_type}/${entry.tmdb_id}`, {
      append_to_response: entry.media_type === "movie" ? "release_dates" : "content_ratings",
    });
    return Response.json({
      overview: details.overview?.trim() || null,
      contentRating: usContentRating(details, entry.media_type),
    });
  } catch (error) {
    console.error("Queue summary lookup failed:", error);
    return errorResponse("Unable to load the summary", 502);
  }
}

export async function GET(request) {
  const member = await currentMember();
  const denied = denyAccess(member, false);
  if (denied) return denied;

  const overviewId = request ? new URL(request.url).searchParams.get("overview") : null;
  if (overviewId !== null) return loadOverview(overviewId);
  try {
    const rows = await sql`
      SELECT queue.*, COALESCE(history.comments, '[]'::jsonb) AS comments
      FROM queue
      LEFT JOIN LATERAL (
        SELECT jsonb_agg(
          jsonb_build_object('id', id::text, 'comment', comment, 'author', author, 'created_at', created_at)
          ORDER BY created_at DESC, id DESC
        ) AS comments
        FROM queue_comments WHERE queue_id = queue.id
      ) AS history ON TRUE
      ORDER BY created_at DESC NULLS LAST, id DESC
    `;
    return Response.json(rows, { headers: { "X-Queue-Role": member.role, "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("GET /api/queue failed:", error);
    return errorResponse("Failed to load queue", 500);
  }
}

function isValidId(id) {
  return /^[1-9]\d{0,18}$/.test(id);
}

async function addComment(body, name) {
  const queueId = String(body.queueId);
  const comment = isValidComment(body.comment) ? body.comment.trim() : "";
  if (!isValidId(queueId) || !name || name.length > 100 || !comment) {
    return errorResponse("A title, name, and comment of up to 500 characters are required", 400);
  }
  const author = name;
  const [added] = await sql`
    INSERT INTO queue_comments (queue_id, author, comment)
    SELECT id, ${author}, ${comment} FROM queue WHERE id = ${queueId}
    RETURNING id::text, author, comment, created_at
  `;
  return added ? Response.json(added, { status: 201 }) : errorResponse("Title not found", 404);
}

export async function POST(request) {
  const member = await currentMember();
  const denied = denyAccess(member, true);
  if (denied) return denied;

  try {
    if (!sameOrigin(request)) return errorResponse("Request origin rejected", 403);
    let body;
    try { body = await request.json(); } catch { return errorResponse("Invalid JSON", 400); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return errorResponse("Invalid request", 400);
    if (Object.hasOwn(body, "queueId")) return await addComment(body, member.name);
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const addedBy = member.name;
    if (!title || !addedBy) return errorResponse("Name and title are required", 400);
    if (title.length > 250 || addedBy.length > 100) return errorResponse("Name or title is too long", 400);

    if (body.comment != null && !isValidComment(body.comment)) {
      return errorResponse("Comment must be text of 500 characters or fewer", 400);
    }
    const comment = body.comment?.trim() || null;

    if ((!Number.isSafeInteger(body.tmdbId) || body.tmdbId <= 0) || !["movie", "tv"].includes(body.mediaType)) {
      const matches = await searchMatches(title);
      if (!matches.length) return errorResponse("No matching movie or TV series was found", 404);
      // Always ask the user to confirm the intended title, including when only one match exists.
      return Response.json({ needsSelection: true, matches });
    }

    const mediaType = body.mediaType;
    const tmdbId = body.tmdbId;
    const details = await tmdb(`/${mediaType}/${tmdbId}`, {
      append_to_response: "credits,watch/providers,external_ids",
    });
    if (!details.id || details.id !== tmdbId) return errorResponse("Selected title was not found", 404);

    const canonicalTitle = mediaType === "movie" ? details.title : details.name;
    const canonicalType = mediaType === "tv" ? "TV" : "Movie";
    const date = mediaType === "movie" ? details.release_date : details.first_air_date;
    const releaseYear = date ? Number.parseInt(date.slice(0, 4), 10) || null : null;
    const castMembers = (details.credits?.cast || [])
      .slice(0, 8)
      .map((person) => person.name)
      .filter(Boolean)
      .join(", ") || null;
    // TMDb provider information is region-specific. Use US availability by default.
    const usProviders = details["watch/providers"]?.results?.US;
    const providers = usProviders?.flatrate || [];
    const streamingService = [...new Set(providers.map((p) => p.provider_name).filter(Boolean))].join(", ") || null;

    const imdbId = mediaType === "movie" ? details.imdb_id : details.external_ids?.imdb_id;
    const { imdbRating, rottenTomatoesRating } = await omdbRatings({ title: canonicalTitle, year: releaseYear, mediaType, imdbId });
    const { tmdbRating, tmdbVoteCount } = tmdbRatings(details);
    const ratingsFetchedAt = new Date().toISOString();
    const author = addedBy;

    // Unique metadata identity enforces duplicate prevention under concurrent requests.
    // Expression index also protects legacy rows with no TMDb identifier.
    const rows = await sql`
      WITH added_title AS (
        INSERT INTO queue (
          title, type, release_year, streaming_service,
          imdb_rating, rotten_tomatoes_rating, cast_members, added_by, tmdb_id, media_type,
          tmdb_rating, tmdb_vote_count, ratings_fetched_at
        ) VALUES (
          ${canonicalTitle}, ${canonicalType},
          ${releaseYear}, ${streamingService},
          ${imdbRating}, ${rottenTomatoesRating}, ${castMembers}, ${addedBy}, ${tmdbId}, ${mediaType},
          ${tmdbRating}, ${tmdbVoteCount}, ${ratingsFetchedAt}
        ) ON CONFLICT DO NOTHING RETURNING *
      ), initial_comment AS (
        INSERT INTO queue_comments (queue_id, author, comment)
        SELECT id, ${author}, note.comment FROM added_title
        CROSS JOIN (VALUES (${comment}::text)) AS note(comment)
        WHERE note.comment IS NOT NULL
      )
      SELECT * FROM added_title
    `;
    if (!rows.length) {
      const [match] = await sql`
        WITH ranked AS (
          SELECT *, row_number() OVER (ORDER BY created_at DESC NULLS LAST, id DESC)::int AS position
          FROM queue
        )
        SELECT position FROM ranked
        WHERE (media_type = ${mediaType} AND tmdb_id = ${tmdbId})
          OR (lower(btrim(title)) = lower(btrim(${canonicalTitle}))
            AND lower(btrim(type)) = lower(btrim(${canonicalType}))
            AND COALESCE(release_year, -1) = COALESCE(${releaseYear}::integer, -1))
        ORDER BY (media_type = ${mediaType} AND tmdb_id = ${tmdbId}) DESC NULLS LAST, position
        LIMIT 1
      `;
      return Response.json({ error: "This title is already in the queue", position: match?.position ?? null }, { status: 409 });
    }
    return Response.json(rows[0], { status: 201 });
  } catch (error) {
    console.error("POST /api/queue failed:", error);
    return errorResponse("Failed to search for or add the title. Check server logs and API configuration.", 500);
  }
}

// FR-008: explicit shared removal only; entries never expire automatically.
function sameOrigin(request) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}
async function removeEntry(request) {
  if (!sameOrigin(request)) return errorResponse("Request origin rejected", 403);
  let body;
  try { body = await request.json(); } catch { return errorResponse("Invalid JSON", 400); }
  const id = String(body?.id ?? "");
  if (!/^[1-9]\d{0,18}$/.test(id)) return errorResponse("Invalid title ID", 400);
  try {
    const rows = await sql`DELETE FROM queue WHERE id = ${id} RETURNING id`;
    if (!rows.length) return errorResponse("Title not found", 404);
    return Response.json(rows[0]);
  } catch (error) {
    console.error("Queue mutation failed", error);
    return errorResponse("Unable to update the shared queue", 500);
  }
}
export async function DELETE(request) {
  const member = await currentMember();
  const denied = denyAccess(member, true);
  if (denied) return denied;
 return removeEntry(request); }


export async function PATCH(request) {
  const member = await currentMember();
  const denied = denyAccess(member, true);
  if (denied) return denied;

  if (!sameOrigin(request)) return errorResponse("Request origin rejected", 403);
  let body;
  try { body = await request.json(); } catch { return errorResponse("Invalid JSON", 400); }
  const id = String(body?.id ?? "");
  if (!/^[1-9]\d{0,18}$/.test(id)) return errorResponse("Invalid title ID", 400);
  if (!isValidComment(body.comment)) {
    return errorResponse("Comment must be text of 500 characters or fewer", 400);
  }

  try {
    const comment = body.comment.trim() || null;
    if (body.commentId !== undefined) {
      const commentId = String(body.commentId);
      if (!isValidId(commentId)) return errorResponse("Invalid comment ID", 400);
      const [entry] = comment === null
        ? await sql`DELETE FROM queue_comments WHERE id = ${commentId} AND queue_id = ${id} RETURNING id::text`
        : await sql`UPDATE queue_comments SET comment = ${comment} WHERE id = ${commentId} AND queue_id = ${id} RETURNING id::text, author, comment, created_at`;
      return entry ? Response.json(entry) : errorResponse("Comment not found", 404);
    }
    const rows = await sql`UPDATE queue SET comment = ${comment} WHERE id = ${id} RETURNING id, comment`;
    if (!rows.length) return errorResponse("Title not found", 404);
    return Response.json(rows[0]);
  } catch (error) {
    console.error("Queue comment update failed:", error);
    return errorResponse("Unable to save the comment", 500);
  }
}

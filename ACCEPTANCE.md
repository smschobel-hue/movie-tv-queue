# Acceptance checks — v1.0.0-rc.2

Steve is the acceptance tester. Use a test Neon branch and Vercel preview before production.
Do not mark a requirement accepted solely from the mocked tests.

| Test | Steps and expected result | Requirements |
|---|---|---|
| A01 | Run migration with existing rows. Count and original fields stay intact; new columns/table exist. Repeat migration successfully. | FR-004, TR-002 |
| A02 | Enter and Save name. Reload/browser restart restores it. Second device has separate name. Verify Neon queue_profiles, no localStorage. Clear cookie and verify fresh name entry. | FR-002 |
| A03 | Search title; select intended movie/year/type from candidates. Before selection no row is inserted. | FR-003,010,011,012,013 |
| A04 | Confirm cast, US subscription services, IMDb, RT, added-by and timestamp against provider output. Missing values read Not available. | FR-014–020 |
| A05 | Add six distinct titles. Only five newest initially; Show More reveals six; Show Less returns to five. | FR-005,006 |
| A06 | Add same selection twice and simultaneously on two devices. Exactly one row persists; duplicate attempt shows message. | FR-007 |
| A07 | With more than five entries, search for an older title. It appears despite initially being hidden. Search is case-insensitive; clearing restores newest five; no-match message is clear. | FR-021 |
| A08 | Cancel Remove: row remains. Confirm Remove: row disappears for everyone; deleting missing ID returns 404. | FR-008 |
| A09 | Open on iPhone, iPad, desktop. Inputs/cards/buttons remain usable. Safari Add to Home Screen launches correct app/icon online. | TR-005,006 |
| A10 | Blank/long name/title, invalid JSON/ID/type: validation or search, no invalid rows; database/API outages show readable errors. | TR-008 |
| A11 | Disable OMDb in preview: add still works with unavailable ratings. Disable TMDB: no false success or insertion. | FR-020, TR-008 |
| A12 | Close/reopen app; queue persists. Review source and browser bundle for no embedded credentials. | FR-004, TR-007 |
| A13 | Check files' release headers, requirements IDs, GitHub commit and Vercel preview/build; verify production after accepted merge. | TR-001,003,004,009–011 |

| A14 | Reload and revisit later: entries remain in creation order. No watched controls exist. Only confirmed Remove deletes a row. | FR-008,022; FR-009 withdrawn |

| A15 | Make /api/profile reject, return 500, malformed JSON, or time out. Name entry and queue controls remain enabled. Enter name and retry Save name after recovery. Delay profile success while typing: manual name is preserved. | Profile outage regression |

## RC.3 additions — November 2, 2026

Preserve A01–A15. User-confirmed RC.2 partial passes: A02 name persistence, A12/A14 queue persistence, A03 TMDB search/multiple-series addition, A05/A14 LIFO ordering. Second-device/cookie-reset, five/all, duplicates, deletion, saved-search and full mobile coverage are not accepted by implication. Run mutating acceptance only on approved disposable fixtures after the Preview gates.

| Test | Steps / expected result | Requirements / record |
|---|---|---|
| A16 | Valid movie and TV OMDb identities yield independent stored IMDb/RT values matching provider output. Missing/invalid key, quota, timeout, network, malformed response, no result and individual missing ratings generate distinct sanitized diagnostics. Optional ratings failure does not block addition. Never log secrets. | FR-014/015/020, TR-007/008; RC2-DEF-001/002 |
| A17 | After separate scope approval, generate bounded dry-run plan, inspect IDs/patches and digest; approve apply separately. Null-only changes preserve ID, created_at, added_by and all old metadata. Changed records skip, retries are safe, wrong host/production/expired/tampered plans fail. Reconcile partial completion and validate rollback readiness. | FR-004/014/015/022; RC2-GAP-001 |
| A18 | Original icon hash matches immutable baseline. Declared favicon/Apple/manifest URLs serve the custom derivatives with correct status/type/size in authorized context. Verify Safari tab/Favorites and fresh Home Screen install/standalone launch on iPhone and iPad; account for auth and caching without disabling protection. | TR-005/006/011; RC2-DEF-003 |
| A19 | TMDB score/count persist independently from IMDb/RT. UI labels TMDB x.x/10 plus votes. Test positive votes, zero score, zero votes, null/legacy values, bad provider numbers, and additive migration rerun/data preservation. Existing rows stay null until authorized enrichment. | FR-023, TR-002; RC2-ENH-001 |

Prioritize remaining A05 (>5 Show More/Less), A06 sequential/concurrent duplicate and A08 cancel/confirm shared deletion checks before release acceptance. No live tests or production release are approved by this file.

## RC.3 live acceptance status — November 28, 2026

Evidence below applies to the RC.3 Preview built from `75549a83413b247824096925f279ec6917326a64` and the isolated Neon branch `preview-v1-rc3` (`br-jolly-block-awtflt20`). Earlier setup notes above and in the implementation plan describe the original baseline.

| Test | Status | Evidence or remaining check |
|---|---|---|
| A01 | Partial | RC.3 migration was applied to the isolated branch after the 11-entry, 3-profile baseline was copied and a recovery branch was created. Live rerun remains unverified. |
| A02 | Partial | Name was initially absent in the RC.3 preview. Steve re-entered it and passed the retest. Remaining coverage includes cookie reset. |
| A03/A04 | Partial | Steve added Brokeback Mountain and saw all three ratings. He also confirmed expected ratings, years and types on the reviewed entries, including The Matrix. Full provider field comparison remains open. |
| A05/A14 | A05 Pass | Steve verified Show More and Show Less on RC.3 on November 28, 2026. Steve previously confirmed newest-first display, and the live API returned 13 entries in descending creation-time order. |
| A06 | Pass | On November 28, 2026, Steve verified that RC.3 Preview rejected a second sequential add of Brokeback Mountain (2005). In the two-device test, one submission added the title and the other was rejected as an existing duplicate. |
| A08 | UI pass | On November 28, 2026, Steve verified in RC.3 Preview that Cancel kept the test title, confirmed Remove deleted it, and the title was absent on the second device after refresh. Missing-ID API behavior remains open for live verification. |
| A09/A18 | Partial | Steve saw the small Safari icon and verified the queue on iPad. The live manifest serves the custom 192 and 512 px icon paths. Fresh Home Screen install and standalone launch on iPhone and iPad remain open. |
| A12 | Pass (queue persistence) | Preview API returned the retained 13 entries on November 28. Credential checks are documented in VALIDATION.md. |
| A13 | Partial | The RC.3 branch tip matched the ready preview when checked. Production still served the earlier main commit. |
| A16 | Partial | Live queue has 12 IMDb and 6 Rotten Tomatoes ratings. Brokeback Mountain has IMDb 7.7 and Rotten Tomatoes 88%. Live diagnostic cases remain open. |
| A17 | Partial | Steve verified sampled enriched entries against expected ratings, years and types. Complete before/after and retry evidence was unavailable in this review. |
| A19 | Partial | Live queue has TMDB score and vote count on all 13 entries. Steve confirmed the separate TMDB display. Edge cases are covered in the implementation validation. |

### Title search observation — November 28, 2026

- Add-title search (A03, FR-010/FR-011): Steve reported that entering `Around the World in 80 Days (1956)` returned no results. Searching for `Around the World in 80 Days` returned selectable versions, including 1956. Retain as an open search usability issue for title queries that include a parenthesized year.
- Duplicate protection (A06, FR-007): Selecting the 1956 result correctly reported that it was already in the queue.
- Saved-queue search (A07, FR-021) remains open. The reported flow returned selectable titles and attempted an add.

A07, A10, A11 and A15 retain their existing test definitions. Record any additional RC.3 live evidence against these cases before closing them.

### App Library launch — November 30, 2026

- A09/A18 (TR-005, TR-006): Steve confirmed that the installed Movie TV Queue icon was visible in App Library and opened the RC.3 queue directly. The initial display showed the newest five of 12 entries. App Library launch passed. Custom artwork appearance and separate iPhone/iPad install coverage remain unverified.

### Duplicate-title navigation request — November 30, 2026

- A06 (FR-007): Steve searched for Outer Banks through the add-title flow. It showed candidate titles and reported that the selected title was already in the queue. The saved entry was near the end of the queue and stayed out of view.
- Requested enhancement: When the add-title flow detects a duplicate, reveal the exact saved entry, even when it is beyond the first five. Keep the duplicate message and prevent a second row from being added.
- A07 (FR-021) remains open. Retest using the separate Search saved titles field.

### Saved-queue search retest — November 30, 2026

- A07 (FR-021), pass: Steve confirmed that Search saved titles showed the saved Outer Banks entry from beyond the newest five. Clearing the search restored the default newest-five queue view. Steve then confirmed that an unmatched search displayed “No matches found” and clearing it restored the newest-first queue.

### Input validation — November 30, 2026

- A10 (TR-008), partial pass: Steve confirmed that submitting a blank add-title search prompted for text entry. The newest-first display and saved queue entries stayed unchanged. Steve also confirmed that pasting a 253-character title kept the first 250 characters and truncated the trailing marker, with no visible change to the queue. Steve confirmed that the long paste in Enter your name ended in 7890 without the trailing marker, and then reentered his saved name. Blank name input, malformed API requests, and outage messages remain open.

### Saved-name restart retest — November 30, 2026

- A02 (FR-002): Steve confirmed his name reappeared after saving it and reopening the app. This passes the restart check.
- A10 (TR-008): Steve cleared the name field and tapped Save name, then reentered and saved his usual name. The validation message and the saved name immediately after the blank attempt were not observed. The RC.3 handler rejects blank input before sending a profile update.

## RC.4 automated regression baselines

Run `npm run test:regression` after installing the locked dependencies with `npm ci`. For an exportable report, run `npm run --silent test:regression -- --json > regression-results.json`. The runner exits with an error code if a case fails or is blocked. Reports include the commit when supplied by the build environment.

| Case | Scenario | Approved baseline |
|---|---|---|
| RC4-001 | Saved-title search with no match | The no-match message appears and the full numbered queue stays visible, newest first. |
| RC4-002 | Exit a saved-title search | Back to full queue and Escape both restore the full numbered list. |
| RC4-003 | Add Brokeback Mountain with a saved search active | The search clears and the title appears at #1, followed by the other 11 numbered titles. |
| RC4-004 | Add, edit, and clear timestamped comments | Comments display the posting name and time, newest first. Edits keep the original posting position, and clearing a comment keeps the title after reload. |
| RC4-005 | Select a title already in the queue | A red duplicate warning identifies its row in the full newest-first queue. |

The executable baselines are in `tests/profile-loading.test.mjs`, with scenario and expected-result metadata in `tests/regression-baseline.json`. These component tests use deterministic fixtures and mocked API responses. The report marks a case **Pass** when its assertions pass, **Fail** when a case assertion fails, and **Blocked** when the test cannot run. Live Preview integration and visual comparisons are outside this component run.

To record an ad hoc case, note the build or Preview URL, starting data, actions, expected result, and actual result. Once the expected behavior is approved, assign the next case ID and use it in both the baseline metadata and the test name. Change an approved baseline when the expected behavior changes.

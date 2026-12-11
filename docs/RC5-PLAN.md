# RC5 user administration

Steve Schobel approved requirements RC5-001 through RC5-006 on December 7, 2026. This approval establishes the requirements baseline. Production rollout remains subject to RC5 acceptance testing.

RC5 starts from RC4 production commit `1175cb9c6786222a0ea428ab8cb324a38d01452b`.
The existing queue is the Shared Queue. Migration 005 creates its group record, accounts and group memberships. Existing titles, comments and attribution are preserved.

| Requirement | Behavior | Acceptance check |
| --- | --- | --- |
| RC5-001 | Members sign in with their own verified email using a one-time code. No separate username or password is required. Each member chooses a saved name as their visible user ID. Use the existing RC4 saved name as the default when available and let the member confirm or change it during setup. The system associates permissions with the verified account. Saved names may be shared by multiple members. | A signed-out request receives 401. An authenticated account without membership receives 403. Verify the one-time code, prefill and confirmation of a saved RC4 name, and an empty name field for a new user. Two accounts with the same saved name retain independent permissions. A saved RC4 browser name grants no access. |
| RC5-002 | A Viewer can browse and search saved entries and expand titles to read ratings, comments and summaries. | A Viewer can read the queue and summaries. Direct add, delete and comment requests receive 403. |
| RC5-003 | An Editor can add and remove titles and manage comments. | Existing RC4 selection, duplicate, deletion and comment checks pass with an Editor. New entries show the signed-in member’s saved name as attribution. |
| RC5-004 | An Admin has Editor access. An Admin-only gear icon opens controls to invite members by email as Viewer or Editor, change roles, revoke access and transfer admin control. Admin controls stay hidden from the main queue until opened. | Only the Admin sees the gear icon and can open its controls. Editors and Viewers receive 403 on admin requests. Invitations are single-use, expire and require verification of the invited email. |
| RC5-005 | Each group has one designated Admin after setup. Before an Admin exists, the welcome screen offers Set up as Admin and Exit setup. The first Admin enters an operator-held one-time setup code, verifies their own email and chooses or confirms a saved name. Exit setup returns to the locked welcome screen without claiming the role. Only the designated Admin can transfer control. | Verify that email verification and the setup code are both required, leaving setup keeps the role available, and simultaneous valid claims result in exactly one Admin. After the first successful claim, reject subsequent setup requests. A role change or revocation applies on the member's next request. A transfer replaces the Admin atomically and leaves exactly one Admin. Direct demotion or revocation of the designated Admin is rejected. |
| RC5-006 | The current group can transition from RC4 while preserving saved content. | Compare title and comment counts and attribution before and after migration on isolated preview data. Verify the first Admin signs in before inviting Editors and Viewers. |

## Implementation order

1. Add the account and group membership schema and verify it against RC4 data.
2. Integrate email one-time-code sign-in and bind the verified provider identity to an account. Bootstrap the first Admin using the one-time setup code and their verified email.
3. Resolve active membership on the server for queue reads and writes. Carry the existing browser-saved name forward as the initial choice for the signed-in profile and update the controls shown to each role.
4. Add the Admin-only gear and invitation, role change, revocation and transfer workflows. Check permissions at the API and lock the group during Admin transfers so demotion and promotion commit together.
5. Run RC4 regression and RC5 acceptance checks on an isolated preview. Keep rollout subject to acceptance. Document recovery for the access-control cutover before production changes.

Separate group databases are planned for RC6. RC5 serves the existing queue through the Shared Queue membership.

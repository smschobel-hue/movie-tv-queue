# RC5 user administration

RC5 starts from RC4 production commit `1175cb9c6786222a0ea428ab8cb324a38d01452b`.
The existing queue is the Shared Queue. Migration 005 creates its group record, accounts and group memberships. Existing titles, comments and attribution are preserved.

| Requirement | Behavior | Acceptance check |
| --- | --- | --- |
| RC5-001 | Members sign in with a verified individual account. | A signed-out request receives 401. An authenticated account without membership receives 403. A saved RC4 browser name grants no access. |
| RC5-002 | A Viewer can browse and search saved entries and expand titles to read ratings, comments and summaries. | A Viewer can read the queue and summaries. Direct add, delete and comment requests receive 403. |
| RC5-003 | An Editor can add and remove titles and manage comments. | Existing RC4 selection, duplicate, deletion and comment checks pass with an Editor. New attribution comes from the signed-in account. |
| RC5-004 | An Admin has Editor access and can invite members, change roles and revoke access. | Editors and Viewers receive 403 on admin requests. Invitations are single-use, expire and require the intended verified identity. |
| RC5-005 | Each group has one designated Admin after setup. Only that Admin can transfer control. | A role change or revocation applies on the member's next request. A transfer replaces the Admin atomically and leaves exactly one Admin. Direct demotion or revocation of the designated Admin is rejected. |
| RC5-006 | The current group can transition from RC4 while preserving saved content. | Compare title and comment counts and attribution before and after migration on isolated preview data. Verify the first Admin signs in before inviting Editors and Viewers. |

## Implementation order

1. Add the account and group membership schema and verify it against RC4 data.
2. Integrate a sign-in provider and bind its verified issuer and subject to an account. Bootstrap the first Admin through an operator-controlled setup step.
3. Resolve active membership on the server for queue reads and writes. Replace the browser-name profile flow with account identity and update the controls shown to each role.
4. Add invitation, role change and revocation workflows. Check permissions at the API and lock the group during Admin transfers so demotion and promotion commit together.
5. Run RC4 regression and RC5 acceptance checks on an isolated preview. Keep rollout subject to acceptance. Document recovery for the access-control cutover before production changes.

Separate group databases are planned for RC6. RC5 serves the existing queue through the Shared Queue membership.

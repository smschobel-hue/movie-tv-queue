# RC5 acceptance script

Record the build timestamp, device, date, and Pass, Fail, or Blocked for each step. Use the RC5 Preview and test data only. For a full run, start with an isolated test database where no Admin has been claimed. Use separate browser sessions or devices for the Admin, Viewer, and Editor. Keep the setup code and email verification codes out of the test notes.

| ID | Test | Expected result |
| --- | --- | --- |
| RC5-A01 | From Safari on iPad or iPhone, follow the Share icon and Add to Home Screen steps. Open the installed app and find **Set up as Admin**. | Correct preview opens, the Vercel toolbar is absent, and the queue is locked before setup. |
| RC5-A02 | Open Admin setup, exit and return. Enter the one-time setup code and your email. Switch to Mail to retrieve the six-digit verification code, then return, verify and confirm your display name. | Exiting leaves setup available. The code entry survives switching apps. The queue unlocks and shows **Signed in as Admin**. A second claim is rejected. |
| RC5-A03 | Open **Manage members** from the gear and add a Read-Only member. | The draft opens with the member in **To**, subject **Movie TV Queue member invitation**, and the member’s invitation link. The list shows pending confirmation. |
| RC5-A04 | Send from Mail, return to the app and tap **Confirm sent**. Close and reopen the app. Open the member list. | Confirmed send time, role and single invitation entry persist. |
| RC5-A05 | Open the received Viewer invitation from Gmail in a separate session. Verify the invited email and confirm a display name. | The app opens before verification. The member can browse and search the queue and cannot add, delete, comment or manage members. The Admin list shows the first sign-in and preserves the send time. |
| RC5-A06 | Invite a second address as Viewer, save its link, cancel the invitation, and re-add that address as Editor. Open the old link while signed out, then open the new link and verify the email. | The old link is rejected by Movie & TV Queue before it grants access. The new link admits the Editor, who can add, comment on and remove a test title. |
| RC5-A07 | For a pending invitation, open **Resend invitation** and dismiss the draft. Repeat, send and confirm. | Dismissal does not add a send timestamp. Confirmation adds a resend timestamp, preserves the original and leaves one member entry. |
| RC5-A08 | Open a fresh invitation, then have the Admin cancel before the invitee completes verification and acceptance. Try to finish. | The server rejects acceptance and the invitee gets no queue access. |
| RC5-A09 | Open an invitation on another device using a different verified email. Try the same link again after successful acceptance by the invited email. | The other address cannot join. The used link cannot be accepted again. |

MR #2 tracks installation guidance and the toolbar. MR #3 tracks the host sign-in redirect, cancellation, draft generation, status and resend. A Vercel sign-in screen blocks app-level invitation checks. Record it as Blocked.

Previously observed on December 15, 2026: Home Screen launch, Gmail receipt, a second Viewer invitation, cancellation removing the list entry, re-inviting the same address as Editor, and member-list persistence passed on the earlier preview. App-level cancellation, member sign-in and permissions remained unverified. Retest on the new build.

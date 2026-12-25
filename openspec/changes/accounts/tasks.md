## 0. Before building

- [x] 0.1 The owner approves this plan (2026-12-24)
- [x] 0.2 The visual pass is finished; the owner said to start (2026-12-24)
- [ ] 0.3 Before the account screens go live (PR 2): the owner has a backup of `/data` outside the server

## 1. Accounts on the server (PR 1)

- [x] 1.1 `accounts/store.ts`: SQLite, migrations, busy timeout; tests on a temporary file
- [x] 1.2 IDs, names, passwords (scrypt, common list, queue); tests, including typing variants of an ID
- [x] 1.3 Sessions and the cookie; `Origin` and JSON checks; tests
- [x] 1.4 Routes: sign up, sign in, sign out (here, everywhere), who am I, change password, new name, delete; limits; tests that unknown ID and wrong password answer alike
- [x] 1.5 Daily backup, seven kept; a test restores one
- [x] 1.6 CI builds the Docker image, starts it and creates an account in it
- [x] 1.7 `docs/playtest.md`: the new files in `/data` and how to restore a backup

## 2. Account screens (PR 2)

- [x] 2.1 `platform/account.ts` (API calls) and the signed-in state in `app/`
- [x] 2.2 Screens: sign up, save your ID, sign in, account; stories, accessibility checks, snapshots
- [x] 2.3 An Account tab on the top-level screens; signed in, the account's call sign is the one online opponents see
- [x] 2.4 End-to-end on a phone: sign up, copy the ID, sign out, sign in, delete; no CSP violation

## 3. Names in matches and history (PR 3)

- [x] 3.0 With the online duel merged: a signed-in seat uses the account's name, whatever the client sends; a rematch in the same room is a match of its own in the history, with the sides swapped
- [x] 3.1 Seats read the session; foreign origins are guests; CORS headers of matchmaking removed; tests
- [x] 3.2 Opponent's name in the lobby and the match; a test that no message contains an ID
- [x] 3.3 Finished online matches and verified bot matches are stored; tests for guest, forfeit, altered match, deleted account
- [x] 3.4 For guests, one quiet line on the result screen: an account keeps their matches (moved here from step 2: it is true only now)
- [x] 3.5 History screen in pages, with empty state; stories and snapshots
- [x] 3.6 Emulated players with accounts: 100 matches at once, every history correct

## 4. Passkeys (PR 4)

- [x] 4.1 Add, list, remove, sign in; new password after a passkey sign-in
- [x] 4.2 End-to-end with a virtual authenticator

## 5. Try it

- [x] 5.1 Security review of the whole change before the last merge. Read: every account route (origin check, limits
  per address and per ID, body size, same answer for a wrong ID and a wrong password), the session cookie
  (`HttpOnly`, `Secure`, `SameSite`), a fresh proof at each sensitive action, passkey challenges (one use, one
  purpose, one account), what the other seat and the logs learn, matchmaking from another site, the dependencies
  (`pnpm audit --prod`: none known). Nothing found that blocks the release
- [ ] 5.2 Owner tries it: on a phone create an account, save the ID, play one match against the bot and one by link; sign in on a computer with the ID and find both in the history; add a passkey and sign in with it

## Why

Matches leave no trace for the person who played them: a player who comes back finds nothing of
theirs. Accounts give each player a place for their matches, and they are the base for points and
matchmaking later. The owner agreed on 2026-12-24 to this order: accounts with match history, then
Elo, then matchmaking when the first real players are invited.

Phase: 4 (platform). It serves no pillar and changes no rule. The owner approved this plan on
2026-12-24. **Building starts only when the visual pass (zoom, graphics, sound) is finished.**

## What Changes

- **Accounts are optional.** Everything playable today stays playable without one.
- **Sign-up** asks only for a password. The server creates a random account ID; the player copies it
  or saves it as a file. No email, no other personal data.
- **Sign-in** with ID and password. It lasts 90 days from the last visit, on any number of devices.
- **A public name** ("Silent Fox 27"), made by the game and re-rolled at will. Opponents see the
  name, never the ID.
- **Account screen:** ID, name, change password, sign out (here or everywhere), delete the account.
- **Match history:** online matches and verified matches against the bot: result, opponent, map,
  own squad, length, date.
- **Optional passkey** (fingerprint, face or device PIN): signs in without the ID, and sets a new
  password when the old one is lost.
- **Storage:** a SQLite file on the existing `/data` volume, with a daily local backup.

## Capabilities

### New Capabilities

- `accounts`: creating, using, protecting and deleting an account.
- `match-history`: which matches a player finds in their history, and what it shows.

### Modified Capabilities

- `server`: a seat knows the account that took it; guests can still take one.

## Non-goals

- Points, leaderboards, matchmaking: their own changes, after this one (see `design.md`).
- Friends, tournaments, leagues, levels, unlocks, chosen avatars.
- A replay viewer. The history only links each match to its recording, so replays can come later.
- Email, social sign-in, recovery by a person. Without the password and without a passkey the account
  is lost, and the screen says so before the player confirms.
- Adding matches played as a guest to an account created afterwards.

## Impact

- `packages/server`: new `accounts/` module; `room.ts` and `server.ts` (who sits where, match ended).
- `apps/client`: `server/serve.ts` (routes), `platform/` (API calls), new account and history screens,
  an entry on the home screen.
- New dependencies: `better-sqlite3`; `@simplewebauthn/server` and `@simplewebauthn/browser` (last
  step only).
- `packages/rules`: untouched, so no simulation is needed.
- The owner's off-site backup of `/data` now matters more: it holds the accounts.

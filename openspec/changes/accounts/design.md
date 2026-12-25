## Context

One Node process serves the site, the notes API and the match server on one port, behind Coolify's
proxy, with a persistent volume on `/data`. Matches are recorded in daily gzipped files that name no
player. Nobody is identified today. The owner's wishes (parking lot, 2026-12-19): random ID that is
not incremental, password, no email, copy or save the ID, optional passkey, match history, Elo later.

## Goals / Non-Goals

**Goals:** an account in under a minute on a phone; nothing personal stored; a leaked database or a
flood of sign-ins does limited harm; data that lets Elo be added later without a migration of
meaning.

**Non-Goals:** more than one server process; roles or an admin panel; everything listed in the
proposal's non-goals.

## Decisions

### 1. SQLite through `better-sqlite3`, in `/data/accounts/accounts.db`

Accounts need unique keys, transactions and queries, which the daily files cannot give. A database
server (Postgres) would be one more service to run and back up for a single process.
Node's own `node:sqlite` would avoid a dependency, but it is experimental in the Node 22 we run and a
release candidate in later versions. `better-sqlite3` 13 ships ready-made binaries for Alpine, so the
image needs no compiler. All SQL lives in one file (`accounts/store.ts`), so changing driver later
touches one file. Write-ahead log on; numbered migrations run at start, after a copy of
the file. Each table arrives with the pull request that uses it.

| Table | Holds |
| --- | --- |
| `accounts` | `key` (internal), `login_id` (unique), `password_hash`, `name`, `created_at` |
| `sessions` | `token_hash`, `account`, `created_at`, `last_seen_at` |
| `matches` | `id` (same as the recording), `mode`, `ended_at`, `map`, `modifier`, `winner`, `reason`, `turn`, `build` |
| `match_players` | `match`, `side`, `account` (null for a guest, the bot or a deleted account), `kind`, `squad` |
| `passkeys` | `credential_id`, `account`, `public_key`, `counter`, `created_at` |

No address, device name or browser is stored.

### 2. The ID: 12 random characters, `7K4M-Q2XP-9T3D`

From `crypto.randomInt` over 32 characters without look-alikes (Crockford base32: no I, L, O, U):
60 bits, so IDs cannot be guessed and say nothing about how many players exist. Typing accepts lower
case, missing dashes, and O/I/L as 0/1/1. The ID is private: only its owner ever receives it.

### 3. Passwords: long enough, no odd rules, hashed with scrypt

- 12 to 128 characters, any characters, no "one capital and one digit" rule, and a bundled list of common
  passwords is refused. NIST SP 800-63B-4 asks 15 for a password used alone; we accept 12 because
  the ID is a second unknown for anyone guessing from outside, and what is protected is a game.
- `crypto.scrypt` with N=2^15, r=8, p=3 (32 MiB), one of the settings OWASP lists. It is built into Node and
  runs off the main thread, so running matches do not stall. Argon2id is OWASP's first choice, but
  Node 22 lacks it and it would add another native dependency. The parameters are stored with each hash, so
  they can be raised at the next sign-in.
- At most two hashes run at once and 20 wait; past that the server answers 503.

### 4. Sessions: a random token in a cookie

A 256-bit token in `__Host-session` (`HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`). The database
holds only its SHA-256, so a leaked copy signs nobody in. 90 days, renewed by use. Changing the
password ends every other session. JWTs were rejected: they cannot be revoked without the same table.

Local storage was rejected because any script on the page could read it.

Requests that change something must be JSON and carry our own `Origin`.

### 5. Seats

The match server reads the cookie when a seat is requested and keeps the account's internal key with
the seat, on the server only. Reconnecting uses the seat's token as today, so signing out mid-match
does not lose the match. The match server library reflects any origin and allows credentials in its
CORS headers: `attachMatches` therefore refuses matchmaking from a page of another
site, and a socket such a page opens by itself is a guest's. A player who goes before the start frees the
seat, so nobody plays on under their name. The seat's account holds until the match ends.

### 6. What each player sees

- **During a match** the only addition is the opponent's name or "Guest", sent with the `players`
  message, never inside the match view. It is not game information: it says nothing about squad, deck or
  position. `view(state, side)` stays the only source of the match itself.
- **In the history** a row shows what its owner knew at the end: result, reason, own squad, map,
  length, opponent's name. The opponent's squad and deck are not shown, because fog may have hidden
  them. The recording holds both sides and stays behind the notes token; the replay change will
  decide what it opens.

### 7. Names are made by the game (owner's choice, 2026-12-24)

Adjective + noun + number from a fixed English list, with a re-roll button: the call signs that the online duel
(`packages/rules/src/callsigns.ts`) already gives to guests, so everybody is named the same way. A free nickname
would need a filter, reports and someone to handle them. Names may repeat; they never sign anyone
in. Changing this later to free nicknames is a new field in the same place.

### 8. Bot matches

The browser already sends them. When the request carries a session, the match is added to the history
only if replaying it gives the recorded result. They can still be made up by a program, so they
will never give points.

### 9. Saving the ID

Browsers save a login when a form holding a username and a password is submitted. The ID does not
exist until sign-up succeeds, so the next step is itself a form with both ("Save your ID": copy,
download as a text file, then **I saved it**). The download holds the ID, never the password.

### 10. Passkeys, last

Passkeys come in their own pull request: accounts are complete without them. They are discoverable credentials with
user verification, bound to `coreheist.com`, so no ID is typed. A sign-in by passkey may set a new
password without the old one; this is the only recovery there is.

- Each change of password or deletion asks for the proof again, the password or a passkey, so the server
  need not remember how a session began. Adding a passkey asks for it too: a passkey opens the account for good,
  and an open session alone must not be enough.
- Challenges are random, kept in memory for five minutes, used once, and tied to what they were given for
  (sign in, add, confirm) and to the account.
- At most ten per account. The device shows the account's ID next to the passkey, which helps find a lost one.

### 11. Limits

| Action | Limit |
| --- | --- |
| Create an account | 5 per address, then one every 10 minutes |
| Sign in | 10 per address, then one every 30 seconds |
| Wrong password for one ID | 10, then one every 5 minutes |

A wrong password and an unknown ID give the same answer after the same work. Limits live in memory, as
today's do, and reset with a deploy. An IPv6 address counts as its /64 network, which one customer owns
whole.

### 12. Backups and disk

Each day the server writes a consistent copy to `/data/accounts/backups/`, keeping seven. It protects from a bad
migration, not from losing the volume: that is the owner's backup in Coolify. The `MAX_DATA_MB`
budget keeps limiting notes and recordings only, so a flood of notes cannot block sign-ins.

### 13. Deleting an account

It needs the password (or a passkey) and is immediate: account, sessions and passkeys are removed, and its
seats in past matches lose the link. Opponents then see "Deleted player". Copies in the daily backups go
within seven days, and the screen says so.

## Risks / Trade-offs

- [Players lose their ID or password] → password manager support, copy and download, a passkey, and a
  plain warning before confirming.
- [A native module fails in the image] → the first pull request builds and starts the image in CI.
- [Two containers during a deploy open the same file] → write-ahead log and a busy timeout; migrations
  only add.
- [Players on one shared address hit the limits] → limits are per burst and refill; numbers are
  constants in one place.

## Migration Plan

Four pull requests, each playable: server accounts, account screens, history, passkeys. The
database is created on first start. Rolling back leaves an unused file.

## What comes later (not in this change)

1. **`rating`: Elo from 1000.** Only online matches between two different accounts count. Every such match is already
   stored with both accounts, the result and the time, so ratings can be computed from the first
   one. To decide there: how fast points move, forfeits, and matches by link between friends, who can
   agree on a result.
2. **`matchmaking`**, when the first real players are invited: a queue, close ratings first and wider as time
   passes, and the offer to play the bot when nobody is found.

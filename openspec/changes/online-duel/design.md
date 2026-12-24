## Decisions

- **Call signs are data, not text.** `packages/rules/src/callsigns.ts` holds two word lists of 24 and a
  number from 10 to 99 (51 840 names). The server accepts a name only if `isCallsign` says the lists make
  it, so nothing typed ever reaches the other seat. The client sends it with its setup; the server sends
  `players { names }` to both seats whenever a name is set, and on join and reconnect.
- **The face-off is client-only.** `HudState.intro` is true until the person has seen it for this match
  and only on turn 1; a match resumed after a reload skips it. It lasts 2.6 s or until a tap.
- **The turn banner** fires on a change of the person's own turn number, never on the first render (a
  reload mid-turn is not announced) and is held while the face-off is up.
- **Rematch** (round 3) keeps the room: when both seats ask, the server makes a new `MatchHost` with the
  same map and modifier, swaps the seats' sides, and publishes as for a new match. A seat that leaves
  cancels it.
- **Signals** (round 4) are ids from a fixed list; the server relays at most one per seat every 3 s.

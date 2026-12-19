## 1. Server

- [x] 1.1 Dockerfile: SOURCE_COMMIT at run time
- [x] 1.2 Public writes: per-address limit, body limit, data budget; tests
- [x] 1.3 Recordings: real maps only, at most 3000 moves; `isCatalogMap`; tests
- [x] 1.4 Matchmaking limit, open-room cap, messages per second; emulated players paced; tests
- [x] 1.5 Token in constant time; security headers; error logging; malformed path 400; tests
- [x] 1.6 Turn clock paused while away: test

## 2. Code

- [x] 2.1 Split `main.ts` (HUD, panels, DOM helpers)
- [x] 2.2 Archive played changes (`match-server`, `match-by-link`)

## 3. Try it

- [ ] 3.1 After deploy: the game loads and plays on coreheist.com (CSP), notes and online matches work, the build id shows

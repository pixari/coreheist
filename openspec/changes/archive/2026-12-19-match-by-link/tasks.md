## 1. Server

- [x] 1.1 30-second turn clock in `MatchRoom`, `clock` message, `MatchHost.timeOut`
- [x] 1.2 `attachMatches`: the match server inside the production server, same port
- [x] 1.3 Tests: the clock moves an idle match on; emulated players still finish every match

## 2. Client

- [x] 2.1 `OnlineSession` (`@colyseus/sdk`): create, join by id, reconnect after reload
- [x] 2.2 Setup: "Play a friend (link)" / "Join the match"; lobby with link, copy and share
- [x] 2.3 Clock in the top bar; "your opponent" in texts, summary and result
- [x] 2.4 Browser test: two pages (one a phone) through the production server

## 3. Deploy and try

- [x] 3.1 Dockerfile runs the workspace (client, notes, matches on port 3000)
- [x] 3.2 The owner plays a match by link with someone (or with themself on two devices) (owner played online, 2026-12-19)

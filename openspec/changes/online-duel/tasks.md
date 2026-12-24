## 1. Who you play

- [x] 1.1 Call sign lists and `isCallsign` in `packages/rules`, with tests
- [x] 1.2 Server: names with the setup, `players` message on set, join and reconnect; test
- [x] 1.3 Client: call sign remembered on the device, re-drawable in the match settings
- [x] 1.4 Lobby: both players face to face (`Versus`), squad state per player
- [x] 1.5 Log, clock and result name the opponent by call sign

## 2. The start and the turns

- [x] 2.1 Face-off at the start of a match (bot and online); not after a reload
- [x] 2.2 "Your turn" sweep, held during the face-off
- [x] 2.3 e2e: face-off names both sides, online by call sign

## 3. Rematch

- [ ] 3.1 Server: rematch requests, new match in the same room with sides swapped
- [ ] 3.2 Result: Rematch online, the opponent's request shown, cancelled when one leaves
- [ ] 3.3 e2e: two players rematch without a new link

## 4. Quick signals

- [ ] 4.1 Fixed list, server relay with a rate limit
- [ ] 4.2 Match screen: send from the menu bar, show by the opponent's name, mute

## 5. Connection

- [ ] 5.1 Opponent presence in the top bar, away banner with time left
- [ ] 5.2 The person's own reconnecting state

## 6. Owner

- [ ] 6.1 Owner plays a match with a second phone and says how it feels

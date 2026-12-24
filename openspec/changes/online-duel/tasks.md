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

- [x] 3.1 Server: rematch requests, new match in the same room with sides swapped
- [x] 3.2 Result: Rematch online, the opponent's request shown, cancelled when one leaves
- [x] 3.3 e2e: two players rematch without a new link

## 4. Quick signals

- [x] 4.1 Fixed list, server relay with a rate limit
- [x] 4.2 Match screen: send from the menu bar, show by the opponent's name, mute

## 5. Connection

- [x] 5.1 Away banner with the time left to come back (presence stays in the lobby and result)
- [x] 5.2 The person's own reconnecting state

## 6. Calling the player back

- [x] 6.1 Invite link carries the sender's call sign; the invited home says who challenges them
- [x] 6.2 While the tab is hidden, its title says "Your turn" or "Opponent joined"
- [x] 6.3 Short vibrations for the big moments on phones that have them, with the effects switch

## 7. The match in numbers

- [x] 7.1 Result screen: damage dealt and taken, downs, losses, cards, tiles, from the person's view only

## 8. Owner

- [ ] 8.1 Owner plays a match with a second phone and says how it feels

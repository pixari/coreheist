## Decisions

- **Two screens, not a landing page.** A page before the menu would put a tap between a player and the
  game. The badge and the button carry the message; the detail is one tap away.
- **Invited players** see the badge but not the feedback button: they came to join a friend.
- **Never claim a message was sent when it was not.** When the game server did not answer at start-up,
  notes fall back to the browser's storage. That is fine for the owner's own notes, not for a
  visitor's feedback, so the form looks for the server again and otherwise says it failed. The text is
  kept, also when the person leaves the form and comes back.
- **What is sent** beside the answers: the build, the screen size, touch or not, and the browser's
  name string. The form says so. They are what a bug report needs.
- **What a player sees of the match:** nothing here reads a match. No data comes from outside
  `view(state, side)`, because none comes from a match at all.
- **What the site keeps** is written on the about page, including that matches are recorded. Recording
  was invisible until now; a page that lists what is kept has to list it.

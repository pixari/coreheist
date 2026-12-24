## Why

The owner, 2026-12-24: the site itself must be complete too: say it is a beta, say we want feedback,
and offer a nice feedback form. Today coreheist.com opens straight on the game menu. A newcomer is not
told what the game is, that it is still changing, or how to say what they think without first playing a
match. A link to the site shared in a chat has no picture and no description.

Pillar: always playable, by anyone, on a phone. Phase: 3 (depth), site groundwork asked for by the owner.

## What Changes

- Home: a Beta badge beside the logo and a Give feedback button on the tagline's line. Play stays one tap away.
- "About the beta": what the game is in three steps, what works, what comes next, what the site keeps.
- Feedback form: a mood, a kind (bug, idea, confusing, praise) and a message. Only one of mood and
  message is needed. It is sent to the existing `POST /api/notes` as a note of kind `feedback`.
- The page gets a title, a description, an icon and a preview picture for shared links.

## Capabilities

### New Capabilities

### Modified Capabilities

- `client`: the beta notice, the about page, the shared-link preview.
- `playtest`: feedback outside a match.

## Non-goals

- No email or other contact field: the project keeps no personal contact data, so nobody can be
  answered. Contact can come with accounts.
- No public list of feedback, no votes, no admin page, no newsletter.
- No separate marketing site: the game menu stays the first screen.

## Impact

`apps/client` (home, two new screens, router, shell, notes, index.html, public files),
docs/playtest.md. The server's endpoint, limits and token do not change. No rule changes.

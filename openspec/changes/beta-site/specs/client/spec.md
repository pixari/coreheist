## ADDED Requirements

### Requirement: The site says it is a beta
The home screen SHALL show that the game is a beta and SHALL lead in one tap to a page that says what the game is, what may change, what comes next and what the site keeps. Starting a match SHALL still take one tap from the home screen.

#### Scenario: First visit
- **WHEN** a person opens the site on a phone
- **THEN** the beta badge, the way to give feedback and the Play button are all visible without scrolling

#### Scenario: Invited to a match
- **WHEN** a person opens an invite link
- **THEN** the home screen shows the invite and the beta badge, and does not ask for feedback

### Requirement: Shared links have a preview
The page SHALL carry a title, a description and a picture that chat and social apps show for a shared link.

#### Scenario: Link in a chat
- **WHEN** someone shares the site's address in an app that shows previews
- **THEN** the preview has the game's name, one sentence and a picture of the game

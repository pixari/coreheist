## ADDED Requirements

### Requirement: Playing needs no account
Every match a person can play signed in SHALL be playable without an account, except where a later change says otherwise.

#### Scenario: Guest plays by link
- **WHEN** a person without an account opens an invite link
- **THEN** they join and play the match without being asked to sign up

### Requirement: Sign-up asks only for a password
Creating an account SHALL ask only for a password. The server SHALL create a random, non-incremental account ID of at least 60 bits. The public name SHALL be the call sign the person already plays with, or one the server draws. It SHALL NOT ask for or store an email address, and SHALL NOT store the network address or device of the player with the account.

#### Scenario: Call sign kept
- **WHEN** a guest who plays as "Silent Fox 27" creates an account
- **THEN** the account is "Silent Fox 27", on every device

#### Scenario: New account
- **WHEN** a person submits an accepted password
- **THEN** they receive a new ID and a name, and they are signed in

### Requirement: The player saves the ID
After sign-up the screen SHALL show the ID with a way to copy it and to download it, SHALL let the browser's password manager save it with the password, and SHALL say that losing the ID or the password without a passkey loses the account.

#### Scenario: Saving
- **WHEN** the account has just been created
- **THEN** the ID, both ways to save it and the warning are on screen until the player confirms

### Requirement: Passwords
A password SHALL have 12 to 128 characters, SHALL NOT be on the list of common passwords, and SHALL NOT need any particular kind of character. A refusal SHALL say why. The server SHALL store only a salted, memory-hard hash and SHALL NOT log passwords.

#### Scenario: Common password
- **WHEN** a person picks a password on the list
- **THEN** it is refused and the screen says it is too common

### Requirement: Sign-in
A player SHALL sign in with ID and password. The ID SHALL be accepted without dashes and in lower case. A wrong password and an unknown ID SHALL get the same answer. Repeated attempts SHALL be limited per network address and per ID.

#### Scenario: Unknown ID
- **WHEN** someone signs in with an ID that does not exist
- **THEN** the answer is the one given for a wrong password

#### Scenario: Too many attempts
- **WHEN** the limit of wrong passwords for an ID is passed
- **THEN** further attempts are refused with the time to wait

### Requirement: Sessions
A sign-in SHALL last 90 days from the last use, in a cookie that page scripts cannot read. The server SHALL store only a hash of its token. A player SHALL be able to sign out on this device or on all of them, and changing the password SHALL end every other session.

#### Scenario: Password changed
- **WHEN** a player changes the password on their phone
- **THEN** the phone stays signed in and their computer is signed out

### Requirement: The ID is private, the name is public
Only the account's owner SHALL ever receive its ID. Other players SHALL see its name. The name SHALL be composed by the game, and its owner SHALL be able to replace it with another composed one.

#### Scenario: Opponent
- **WHEN** two signed-in players meet in a match
- **THEN** each receives the other's name and nothing sent to either contains the other's ID

### Requirement: Deleting an account
A player SHALL be able to delete their account after confirming with the password or a passkey. The account, its sessions and its passkeys SHALL be removed at once, and its past matches SHALL no longer be linked to it.

#### Scenario: Deleted opponent
- **WHEN** a player's past opponent has deleted their account
- **THEN** the player still has the match in their history, against "Deleted player"

### Requirement: Passkey
A signed-in player SHALL be able to add and remove passkeys. A passkey SHALL sign in without typing the ID, and SHALL allow setting a new password without the old one. No feature SHALL require a passkey.

Adding one SHALL need the password or another passkey.

#### Scenario: Someone at an unlocked device
- **WHEN** a person who does not know the password uses a browser left signed in
- **THEN** they cannot add a passkey, change the password or delete the account

#### Scenario: Forgotten password
- **WHEN** a player who lost the password signs in with a passkey
- **THEN** they see their ID and can set a new password

### Requirement: Accounts are backed up
The server SHALL write a consistent copy of the accounts every day and keep the last seven.

#### Scenario: Restore
- **WHEN** a daily copy is put in place of the database
- **THEN** the server starts and players sign in as on that day

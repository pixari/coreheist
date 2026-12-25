## Decisions

### 1. A queue room

Players who search join one `queue` room. Every second it pairs those who fit, creates the match on the server and tells
both its ID; they join it like an invited friend, so names, ratings, reconnecting and rematches are the ones
that exist. The ID is random and only these two receive it. The queue lives in memory: a restart empties it,
and the screen offers to search again.

### 2. Who meets whom

The longest-waiting player is served first and gets the closest rating it accepts. Both must accept: a player
accepts a difference of 100 points at once and 30 more for each second waited; after 30 seconds, anyone.
Few people play today, so a match soon is worth more than a perfect one. Two searches from the same account
never meet.

### 3. The match

The map is one of the vetted generated ones, which are the fairest (the starting side wins 45 to 55%), at night one
time in four. Two accounts play for the rating under the same rules as any online match.

### 4. The opponent who does not come

A found match must start within 15 seconds. If one player leaves or never arrives, the room tells the other
and closes, and their search starts again.

### 5. Nobody there

The screen says how many are searching, and "Play the bot" is there from the first second. After a found
match, "New match" searches again.

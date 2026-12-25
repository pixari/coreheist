## Decisions

### 1. Elo, with a larger step for the first 20 matches

Expected score `1 / (1 + 10^((theirs - own) / 400))`; the rating moves by `K × (score - expected)`,
rounded to a whole number. K is 40 for an account's first 20 rated matches and 20 after. A draw counts half.

Simulated with 60 invented players (strength spread 200 points, 11% draws, 150 runs): after 20 matches 84% of the pairs
are in the right order and the mean error is 95 points; after 60, 91% and 65. With K 20 from the start
the error after 20 matches is 116. Glicko was left out: better numbers with rare players, but harder to
explain, and the rating can be recomputed from the kept matches if we change our mind.

### 2. Rated in the same step that keeps the match

The transaction that adds a match to the history also moves both ratings, so a match is never kept
without its points or counted twice (its ID is unique). The seat keeps the change and the rating it led to. The account
holds the current rating and how many rated matches it has.

Rated only when all of this holds: online, two accounts that both still exist, not the same one, and
fewer than three rated matches between them in the 24 hours before this one ended.

Matches kept before this change are rated once, in order, when the database is migrated.

### 3. What each player is told

The `players` message carries both names already; it now carries the ratings and whether the match will count
(`yes`, `limit`, or `no` when a seat is a guest's). After the end a `rated` message carries both changes.
All of it is public between the two players and says nothing about the match itself, which still comes only from
`view(state, side)`.

### 4. Cheating

Two friends can agree on results, and no formula prevents it. The limit makes it slow: three gifts from an
equal friend are worth about 50 points. Throwaway accounts can still be beaten for points; with no
leaderboard and no prize the gain is only a number. Any future leaderboard needs a stronger rule, such as
counting only opponents found by matchmaking.

### 5. A deleted account

Its opponents keep the points they won or lost.

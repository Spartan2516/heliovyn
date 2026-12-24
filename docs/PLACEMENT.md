# How places are chosen

The placement engine ([`src/placement/optimize.ts`](../src/placement/optimize.ts)) compares every allowed
position on a grid. It does not learn or guess, and the same input always gives the same answer.

## Steps

1. **Simulate your hours.** Exposure is calculated as described in [MATH.md](MATH.md), but only for the hours you
   chose and at the height you chose. For “the whole year” it covers one date per season and is averaged per day.
2. **List positions.** The piece moves across the room in steps of one grid cell (10 cm at standard detail),
   always including positions flush with the far walls. If it may be turned, both directions are tried.
3. **Drop what breaks a rule.** The piece must fit in the room and stay out of blocked areas and other furniture,
   plus any space you asked for. If chosen, it must touch a wall, and it must stay out of the 50 cm in front of any
   window whose sill is lower than the piece.
4. **Measure exposure.** $E$ is the average over the piece's footprint. A
   [summed-area table](https://en.wikipedia.org/wiki/Summed-area_table) gives this in constant time for each
   position, however large the piece is. Partly covered cells count in proportion.
5. **Score and pick.**

## The score

```math
\text{score} = 100 (0.90 S + 0.07 W + 0.03 N)
```

**$S$, sunlight.** With $E_\text{max}$ the most exposure any allowed position gets:

| Goal                  | $S$                                    |
| --------------------- | -------------------------------------- |
| Keep direct sun off   | $1 - E/E_\text{max}$                   |
| Get the most sun      | $E/E_\text{max}$                       |
| Balance sun and shade | $1 - \lvert 2E/E_\text{max} - 1\rvert$ |
| Morning reading spot  | as “most sun”, from 7:00 to 11:00      |
| Afternoon sunlight    | as “most sun”, from 13:00 to 18:00     |

If no sun reaches any allowed position, $E/E_\text{max}$ counts as 0.

**$W$, wall.** 1 if the back is against a wall, 0.5 if only another side is, otherwise 0.

**$N$, nearby.** 1 for the current position, falling to 0 a room's diagonal away.

$W$ and $N$ are small on purpose. They mostly settle ties, which are common when many places get no sun at all.
The weights are a judgement about what is practical, not something measured.

## Three different answers

The best three scores would usually be the same spot shifted by one cell. After each pick, positions that overlap
it are skipped. If that leaves fewer than three, positions whose centres are at least 60 cm apart (or the piece's
shorter side, if longer) are allowed too. Ties go to the position nearest the top of the plan, then the left.

## What the result means

- It is the best of the **sampled** positions. A slightly better one may lie between grid points, or at an angle
  other than 90 degrees. It is not a proven optimum.
- Scores only compare positions within one search. To compare two rooms, use minutes.
- Exposure is averaged over the footprint. A large piece can score well while one end is in the sun, so check the
  heatmap.
- Only direct sun is considered. Doors that open, walking space, outlets and views are up to you, or a blocked
  area.

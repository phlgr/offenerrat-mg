---
name: verify-fraktion-timeline
description: Check a change to how the pipeline assigns each person a Fraktion per session (scripts/fraktion.ts, timeline() and partyAt() in scripts/build.ts, Wahlperiode boundaries, PARTY_FROM, BLIP) against the exhaustive Fraktion timeline check. Use before committing any edit to those, or when a person shows up under two Fraktionen or loses a real Fraktionswechsel.
---

# Verify the Fraktion timeline

The pipeline reads a Fraktion for each person from every session's minutes, then `smoothSlips` in
`scripts/fraktion.ts` decides which labels are misprints. Two promises depend on it:

- A Fraktion printed for at most `BLIP` (2) sessions in a row, between sessions that agree on another one, is a slip.
  If it is kept, the person is listed under two Fraktionen (Baues, Hildemann before #44).
- A Fraktion that lasts longer than a slip is a real Fraktionswechsel and stays. If it is rewritten, the switch
  disappears from profiles and the Fraktionswechsel list (Gutowski before 94c2c18).

## What is checked

`tests/fraktion.test.ts` runs the real `smoothSlips` on every timeline of 1 to 9 sessions over CDU, FDP and AfD, with
the Wahlperiode boundary VIII→IX at every position (so AfD, allowed from IX by `PARTY_FROM`, is only stated where the
pipeline would accept it). That is 86,525 timelines, in under a second. It asserts, for each one:

1. Session dates stay as they were.
2. No one is placed in a Fraktion before it entered the Rat (`partyOk`).
3. Only Fraktionen stated in the minutes for that person are assigned.
4. A run longer than `BLIP` keeps its Fraktion.
5. A run of at most `BLIP` sessions between two runs of the same Fraktion becomes that Fraktion.

A second block proves the check can fail. It runs properties 4 and 5 against the two implementations that shipped
before (the same-Wahlperiode single-session smoother before #44, and the majority of the Wahlperiode before 94c2c18) and
expects a counterexample from each, including the real Baues and Gutowski sequences.

## Coverage record

- `scripts/fraktion.ts`: `smoothSlips`, `partyOk`, `PARTY_FROM`, `BLIP`, `wp`, `WP_ORDER`. Covered.
- `scripts/build.ts`: `timeline()` builds the raw timeline (picks one Fraktion per session, breaks ties by the previous
  session, then by the person's overall count) and caches the smoothed one. Not covered. Its output is the input
  domain above.
- `scripts/build.ts`: `partyAt()` and `partyOf()`, which read the timeline. Not covered.
- Real data: `tests/stats.test.ts` checks Baues and Hildemann have one Fraktion and Gutowski keeps Piraten → FDP.

Last confirmed against the code at commit `8a4e9c7` (the covered functions were moved verbatim from
`scripts/build.ts` into `scripts/fraktion.ts` on top of it, with byte-identical `src/data/rat.json`).

## When to run

Run it if your diff touches any line in `scripts/fraktion.ts`, or `timeline`, `partyAt`, `partyOf` in
`scripts/build.ts`. To see whether the covered code moved since the last confirmation:

```sh
git log --oneline 8a4e9c7.. -- scripts/fraktion.ts scripts/build.ts
```

## Run

```sh
bun test tests/fraktion.test.ts
```

`bun test` in CI runs it too. A pass prints 8 pass, 0 fail. One of those is `test.failing` (see Open finding), which
passes while the finding stands.

## Read a failure

A failure prints the property, then the minutes and the result as `date Fraktion` lists, for example:

```
CDU from 2013-02-01 between FDP sessions stayed
  minutes: 2013-01-01 FDP, 2013-02-01 CDU, 2013-03-01 FDP
  result:  2013-01-01 FDP, 2013-02-01 CDU, 2013-03-01 FDP
```

Read it as: a person whose minutes say FDP, CDU, FDP ends up with CDU for one session, so the site lists them under
two Fraktionen.

- **A real bug.** The counterexample is a sequence the minutes could plausibly contain, and the result breaks the
  promise in the property's name. Fix `smoothSlips`, not the test.
- **A modeling error.** The counterexample needs a timeline `timeline()` can't produce, such as AfD before 2014-07
  or two entries on one date. Fix the generator in `timelines()` to match what `timeline()` emits, and say so in the PR.
- **An intended change.** If you change what counts as a slip (say `BLIP` becomes 3), update the property, keep the
  historical mutants failing, and say in the PR which promise changed and why.

After any change, rerun the pipeline and compare `src/data/rat.json` (see AGENTS.md for copying `work/` into a
worktree): `bun run data:build && bun run data:export && git diff --stat src/data/rat.json`.

## Open finding

`smoothSlips` reads its neighbours from the unsmoothed minutes, so alternating labels leave a one-off Fraktion and can
even move it onto a correct label. Minutes CDU, FDP, CDU, FDP, CDU come out as CDU, CDU, FDP, CDU, CDU: the third
session, which the minutes print as CDU, becomes FDP. No person in the current data has such a sequence (checked on
all 343 timelines at `8a4e9c7`). The test `leaves no one-off Fraktion after smoothing` is marked `test.failing`. When
you fix it, change it to `test` and rerun the pipeline.

## Known limit

The `partyOk(around, …)` guard inside `smoothSlips` can't change any result today. `PARTY_FROM` only says when a
Fraktion entered the Rat, so a slip between two sessions of a Fraktion always lies after its entry. Deleting the guard
passes the check. Property 2 starts to bite only if `PARTY_FROM` gains an end (a Fraktion that left the Rat). If you add
one, extend `timelines()` so a Fraktion can also be disallowed after a boundary, and confirm deleting the guard fails.

## Update this skill

Move the sync commit forward only after you have read the covered functions at the new commit and confirmed the
check still runs them and its generator still matches what `timeline()` produces.

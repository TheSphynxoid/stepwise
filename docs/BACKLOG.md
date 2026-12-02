# Backlog

Library features asked for by consumers, waiting for a release. Remove an
entry when it ships (and mention it in the CHANGELOG).

## Per-step delay for the built-in timer (next release)

**Asked by:** the story game prototyped in the `lighthouse` repo (2026-11-21).
Its timing is authored per beat: a pause before a line, a held silence, a
line cut off by a bell. Today the built-in timer waits `baseDelayMs / speed`
before every frame (`use-step-player.ts`, the autoplay effect), so each step
can't have its own delay.

**Proposal:** an optional `delayOf?: (frame: number, step) => number` (ms at
1× speed) on `StepPlayerOptions`. `useStepPlayer` has no steps, so it takes
`delayOf(frame)`; `TraceOptions` adds the step, the same way `holdAt` does.
The timer uses `delayOf(index) ?? baseDelayMs`, still divided by `speed`.
The hooks built on a trace (useSimulation, useWalk, usePrompts) pass it
through like the other trace options.

- Additive and optional, so it's a **minor** release by the policy in
  AGENTS.md ("Releasing"), not a patch.
- Reduced motion: unchanged (autoplay is already gated).
- Tests: a per-frame delay is honoured; `speed` still scales it; an
  undefined return falls back to `baseDelayMs`; changing `delayOf` between
  renders doesn't restart the timer (read it through a ref, invariant 7).
- Docs: `/docs` reference (`app/docs/api.ts`), LLMS.md, and a line in the
  `/player` or `/guide` example.

**What building it taught (lighthouse, milestone 1):** `delayOf` alone does
not give the game its clock. The game mixes auto beats (they follow by
themselves) and reader beats (they wait for a click), and a manual `next()` /
`seek()` pauses playback. A `PlayerEngine` hits the same wall: the player
pauses the engine on every manual move. So the built-in path needs both
pieces:

- autoplay, with `delayOf` for each auto beat's gap;
- `holdAt` on the reader beats, with `release()` on the reader's click, so
  the click lets playback go on instead of pausing it.

The game also holds the click through an authored stay (a silence before a
reader beat can't be clicked through), which would be a third piece if the
library takes the whole clock: a minimum time on a held frame before
`release()` takes effect.

**Meanwhile:** the game runs its own clock, `useBeatClock`
(`src/engine/ink/useBeatClock.ts` in lighthouse), over a paused player:
it calls `next()` after each gap, only at the furthest frame reached, and
`seek()`s to the end of an auto run on Skip. It can switch to the built-in
timer once `delayOf` and the hold/release behaviour above both exist.

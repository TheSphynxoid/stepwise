"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { diffTraces, stepKey } from "./core";
import type { TraceDiff, WalkSimulation, WalkStep } from "./core";
import { useRebuiltInputWarning } from "./use-simulation";
import type { SimulationOptions, SimulationPlayer } from "./use-simulation";
import { parseList, serializeList } from "./use-run-links";
import { indexKey, useWalkRun } from "./use-walk-run";
import { useIsomorphicLayoutEffect, isDev } from "./env";

/** Keep the choices in the URL hash (`#path=a.b.a`), so a link replays the same walk. */
export interface SyncChoicesOptions<Choice> {
  /** Hash key for the choices. Must differ from `syncHash` and `syncInput.key`. */
  key: string;
  /** One choice → a URL-safe string. */
  serialize: (choice: Choice) => string;
  /** String → choice, or null to reject (the whole linked path is then ignored). */
  parse: (value: string) => Choice | null;
}

export interface WalkOptions<S extends WalkStep, Input, Choice> extends SimulationOptions<S, Input> {
  /** Choices to start with (read once, on mount). */
  choices?: readonly Choice[];
  /**
   * Where the playhead stays when the input changes and the walk is
   * replayed: on the step with the same `key` (default), or at the same
   * index, for walks where step i means "after i inputs" (`fromGraph`).
   */
  anchor?: "key" | "index";
  /** Deep-link the choices (see `SyncChoicesOptions`). Restored with `syncInput`, before the frame. */
  syncChoices?: SyncChoicesOptions<Choice>;
}

export interface WalkPlayer<S extends WalkStep, Choice> extends SimulationPlayer<S> {
  /** The choices made so far, in order. With the input, they are the walk. */
  choices: readonly Choice[];
  /** Indices of the choice points on the path. */
  choicePoints: readonly number[];
  /** The path ends on a choice point waiting for `choose`. Playback holds there. */
  awaiting: boolean;
  /**
   * Answer the choice point the playhead is on. At the end of the path the
   * walk continues; on an earlier choice point a different answer cuts off
   * the old future and replays from there (the same answer keeps it). The
   * playhead moves to the step after the choice point, and playback that
   * was held there resumes. Off a choice point, nothing happens.
   */
  choose: (choice: Choice) => void;
  /** The answer given at `frame`, if it's an answered choice point. */
  choiceAt: (frame: number) => Choice | undefined;
  /** What the last re-run changed (see `diffTraces`); null before the first. */
  lastChange: TraceDiff | null;
}


/**
 * A walk: a simulation that branches on the reader's choices (see
 * `WalkSimulation`). Like `useSimulation`, plus `choose`. The path is a
 * pure function of (input, seed, choices): answering forward continues the
 * running generator, anything else (a changed answer, a new input, a link,
 * a remount) replays it, so links, re-anchoring and StrictMode behave
 * exactly as for simulations.
 *
 *   const walk = useWalk(lesson, input, { autoPlay: true });
 *   {walk.awaiting && walk.frame === walk.steps.length - 1 && (
 *     <button onClick={() => walk.choose("first")}>First element</button>
 *   )}
 *   <PlayerBar player={walk.player} toneAt={walk.toneAt} titleAt={walk.titleAt} />
 */
export function useWalk<Input, S extends WalkStep, Choice>(
  simulation: WalkSimulation<Input, S, Choice>,
  input: Input,
  opts?: WalkOptions<S, Input, Choice>
): WalkPlayer<S, Choice> {
  const { syncChoices, choices: initialChoices, ...runOpts } = opts ?? {};
  const [choices, setChoices] = useState<readonly Choice[]>(() => initialChoices ?? []);
  const choicesRef = useRef(choices);
  choicesRef.current = choices;
  const { result, trace } = useWalkRun(simulation, input, choices, {
    ...runOpts,
    links: [
      syncChoices
        ? {
            key: syncChoices.key,
            read: (raw) => parseList(raw, syncChoices.parse, false),
            write: (v) => serializeList(v as readonly Choice[], syncChoices.serialize),
            value: choices,
            restore: (v) => setChoices(v as readonly Choice[]),
          }
        : null,
    ],
  });
  useRebuiltInputWarning(input, "useWalk");
  const lastChange = useLastChange(result.steps, runOpts.anchor === "index" ? indexKey : runOpts.keyOf);
  const resultRef = useRef(result);
  resultRef.current = result;
  const { jump, release } = trace.player;

  const frameRef = useRef(trace.frame);
  frameRef.current = trace.frame;
  const heldRef = useRef(trace.player.held);
  heldRef.current = trace.player.held;
  // After a choice, the playhead moves past the choice point once the new
  // path has rendered (re-anchoring alone would keep it on the choice point).
  const pending = useRef<{ choices: readonly Choice[]; frame: number } | null>(null);
  useIsomorphicLayoutEffect(() => {
    const p = pending.current;
    if (!p || p.choices !== choices) return;
    pending.current = null;
    jump(p.frame);
  }, [choices, jump]);

  const choose = useCallback(
    (choice: Choice) => {
      const f = frameRef.current;
      const ord = resultRef.current.choicePoints.indexOf(f);
      if (ord < 0) {
        if (isDev) console.warn("[stepwise] useWalk: choose() called off a choice point; ignored.");
        return;
      }
      const prev = choicesRef.current;
      const resume = heldRef.current === f;
      if (ord < prev.length && Object.is(prev[ord], choice)) {
        // The same answer: the future is unchanged, just move into it.
        if (resume) release();
        jump(f + 1);
        return;
      }
      const next = [...prev.slice(0, ord), choice];
      pending.current = { choices: next, frame: f + 1 };
      setChoices(next);
      if (resume) release();
    },
    [jump, release]
  );

  const choiceAt = useCallback((frame: number) => {
    const ord = resultRef.current.choicePoints.indexOf(frame);
    return ord >= 0 && ord < choicesRef.current.length ? choicesRef.current[ord] : undefined;
  }, []);

  return useMemo(
    () => ({
      ...trace,
      steps: result.steps,
      truncated: result.truncated,
      error: result.error,
      seed: result.seed,
      choices,
      choicePoints: result.choicePoints,
      awaiting: result.awaiting,
      choose,
      choiceAt,
      lastChange,
    }),
    [trace, result, choices, choose, choiceAt, lastChange]
  );
}

/**
 * What the last re-run changed, paired the same way the playhead anchors.
 * Diffed once per new steps array, never on a playback render.
 */
function useLastChange<S extends WalkStep>(
  steps: readonly S[],
  keyFn: ((step: S, index: number) => string | undefined) | undefined
): TraceDiff | null {
  const ref = useRef<{ steps: readonly S[]; change: TraceDiff | null }>({ steps, change: null });
  if (ref.current.steps !== steps) {
    const keyOf = keyFn ?? (steps.some((s) => stepKey(s) !== undefined) ? stepKey : undefined);
    ref.current = { steps, change: diffTraces(ref.current.steps, steps, { keyOf }) };
  }
  return ref.current.change;
}

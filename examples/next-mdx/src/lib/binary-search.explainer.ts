import { defineExplainer } from "@sphynxoid/stepwise/core";
import { binarySearch as search, type Frame, type SearchInput } from "./binary-search";

// The explainer as data: the simulation, the default input, how the input
// goes into a link, and where to stop and ask. A plain module (no
// "use client"), so the server can run it to the first frame and the client
// can re-run it when the reader edits the input.

export const MIN_VALUE = 1;
export const MAX_VALUE = 99;
export const inRange = (v: number) => Number.isInteger(v) && v >= MIN_VALUE && v <= MAX_VALUE;

export const binarySearch = defineExplainer<SearchInput, Frame>({
  name: "binary-search",
  simulation: search,
  input: {
    default: { arr: [3, 9, 14, 25, 34, 47, 61], target: 34 },
    // `#in=3.9.14.25.34.47.61~34`: the exact input, so a shared link replays the same run.
    serialize: (input) => `${input.arr.join(".")}~${input.target}`,
    // Links come from strangers: anything outside the editor's limits is ignored.
    parse: (raw) => {
      const [rawArr, rawTarget] = raw.split("~");
      const arr = (rawArr ?? "").split(".").map(Number);
      const target = Number(rawTarget);
      if (arr.length < 2 || arr.length > 12 || !arr.every(inRange) || !inRange(target)) return null;
      return { arr: arr.sort((x, y) => x - y), target };
    },
  },
  // Predict mode pauses at every comparison. The truth is simply the next
  // frame of the trace: the search went left, went right, or stopped.
  predict: {
    at: (step) => step.kind === "compare",
    options: [
      { value: "left", label: "Left" },
      { value: "right", label: "Right" },
      { value: "found", label: "Found here" },
    ],
    truth: (next) => next?.kind,
    feedback: (guess, truth) => {
      const why =
        truth === "found"
          ? "this probe is exactly the target, so the search stops right here."
          : truth === "left"
            ? "the probe is bigger than the target, so everything to its right is dismissed."
            : "the probe is smaller than the target, so everything to its left is dismissed.";
      return `${guess === truth ? "Right —" : "Not quite:"} ${why}`;
    },
    hint: "(Hint: compare the highlighted probe with the target.)",
  },
});

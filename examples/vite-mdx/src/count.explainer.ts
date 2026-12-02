import { defineExplainer, type Simulation, type StepwiseStep } from "@sphynxoid/stepwise/core";

// The definition: a plain module with no React in it. In this app it runs in
// the browser; on a server-rendering host the same file could be precomputed.

export const MAX_N = 12;

export type CountInput = { n: number };
export type CountStep = StepwiseStep<{ kind: "start" | "count" | "done"; count: number; n: number }>;

const counting: Simulation<CountInput, CountStep> = function* ({ n }) {
  yield { key: "start", kind: "start", tone: "neutral", label: `nothing counted yet, ${n} to go`, code: ["let count = 0"], count: 0, n };
  for (let i = 1; i <= n; i++) {
    yield {
      key: `c${i}`,
      kind: "count",
      tone: "accent",
      label: `count ${i}: ${n - i} left`,
      code: [`count = ${i}   // count + 1`],
      count: i,
      n,
    };
  }
  yield { key: "done", kind: "done", tone: "good", label: `done: counted to ${n}`, code: [`return count   // ${n}`], count: n, n };
};

export const count = defineExplainer({
  name: "count",
  simulation: counting,
  input: {
    default: { n: 5 },
    // `#in=5`: the input goes into links with the frame.
    serialize: ({ n }) => String(n),
    parse: (raw) => {
      const n = Number(raw);
      return Number.isInteger(n) && n >= 1 && n <= MAX_N ? { n } : null;
    },
  },
});

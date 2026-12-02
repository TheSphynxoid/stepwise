import { createExplainer, useExplainer } from "@sphynxoid/stepwise/kit";
import { count, MAX_N, type CountInput, type CountStep } from "./count.explainer";

// The view draws one frame; the player, the links and the keyboard come from
// the kit. "One more" edits the input, and the run recomputes in place.
function Dots() {
  const { step, input, setInput } = useExplainer<CountInput, CountStep>();
  if (!step) return null;
  return (
    <div className="count">
      <div className="dots" role="img" aria-label={`${step.count} of ${step.n} counted`}>
        {Array.from({ length: step.n }, (_, i) => (
          <span key={i} className={i < step.count ? "dot is-on" : "dot"} />
        ))}
      </div>
      <button type="button" disabled={input.n >= MAX_N} onClick={() => setInput((prev) => ({ n: Math.min(MAX_N, prev.n + 1) }))}>
        One more
      </button>
    </div>
  );
}

// No server here, so no `precomputed` wrapper: the component computes the
// trace in the browser.
export const Count = createExplainer({ definition: count, view: Dots });

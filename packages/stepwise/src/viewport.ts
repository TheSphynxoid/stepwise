// Internal: call `update` at most once per animation frame while the window
// scrolls or resizes. `schedule` queues a run by hand; `stop` removes the
// listeners and drops a queued run. Call only in the browser (an effect).
// (glossary.tsx keeps its own copy: it ships alone in the shadcn registry.)
export function onViewportChange(update: () => void): { schedule: () => void; stop: () => void } {
  let raf = 0;
  const run = () => {
    raf = 0;
    update();
  };
  const schedule = () => {
    if (!raf) raf = requestAnimationFrame(run);
  };
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  return {
    schedule,
    stop: () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}

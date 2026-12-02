"use client";

import { memo, useEffect, useMemo, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "./cn";
import { flattenChapters } from "./core";
import { defaultTheme, type StepwiseTheme } from "./theme";
import { useFocusTrap } from "./use-focus-trap";
import type { Chapter, ShortcutItem, StepTone, TourStepInput } from "./types";

// Back-compat re-exports: the default theme maps, injectable per component.
export const TONE_SEGMENT_CLASS = defaultTheme.toneSegment;
export const TONE_CHIP_CLASS = defaultTheme.toneChip;

// Every component root carries `data-stepwise`: the precompiled stylesheet
// (styles.css) scopes its preflight to those subtrees, so non-Tailwind hosts
// get normalized buttons/margins without a global reset.

// ─── Internal button (replaces external UI-kit imports) ─────────────────────

const BTN_BASE = defaultTheme.buttonBase;
const BTN_GHOST = defaultTheme.buttonVariants.ghost;
const BTN_OUTLINE = defaultTheme.buttonVariants.outline;
const BTN_PRIMARY = defaultTheme.buttonVariants.primary;

function StepButton({
  variant = "ghost",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "ghost" | "outline" | "primary" }) {
  const variantClass =
    variant === "outline" ? BTN_OUTLINE : variant === "primary" ? BTN_PRIMARY : BTN_GHOST;
  return <button type="button" {...props} className={cn(BTN_BASE, variantClass, className)} />;
}

// ─── Code block ──────────────────────────────────────────────────────────────

export function CodeBlock({
  lines = [],
  theme = defaultTheme,
  className,
}: {
  /** One string per line; `//` starts a dimmed comment. Optional, so `step.code` passes as is. */
  lines?: readonly string[];
  theme?: StepwiseTheme;
  className?: string;
}) {
  return (
    <div data-stepwise="" className={cn(theme.codeBlock, className)}>
      {lines.map((line, i) => {
        const commentStart = line.indexOf("//");
        if (commentStart === 0) {
          return (
            <div key={i} className={cn("whitespace-pre", theme.codeMuted)}>
              {line}
            </div>
          );
        }
        if (commentStart > 0) {
          return (
            <div key={i} className="whitespace-pre">
              <span className="text-foreground/85">{line.slice(0, commentStart)}</span>
              <span className={theme.codeMuted}>{line.slice(commentStart)}</span>
            </div>
          );
        }
        return (
          <div key={i} className="whitespace-pre text-foreground/85">
            {line}
          </div>
        );
      })}
    </div>
  );
}

// ─── Scrubber + player bar ───────────────────────────────────────────────────

export interface ScrubberLabels {
  /** aria-label for the slider. */
  scrubber?: string;
  /** aria-valuetext for the current position. Receives the frame index. */
  frame?: (i: number) => string;
}

// One frame's segment. Memoized: on a playback tick only the two segments
// whose `active` flips re-render (toneAt/titleAt/onSeek from the hooks are
// stable), not the whole strip.
const Segment = memo(function Segment({
  i,
  active,
  toneAt,
  titleAt,
  onSeek,
  theme,
}: {
  i: number;
  active: boolean;
  toneAt?: (i: number) => StepTone;
  titleAt?: (i: number) => string;
  onSeek: (i: number) => void;
  theme: StepwiseTheme;
}) {
  return (
    <div
      aria-hidden="true"
      title={titleAt ? titleAt(i) : `frame ${i + 1}`}
      onClick={() => onSeek(i)}
      className={cn(
        "h-3.5 flex-1 min-w-[3px] rounded-[2px] transition-all cursor-pointer",
        theme.toneSegment[toneAt?.(i) ?? "neutral"],
        active && "ring-2 ring-primary scale-y-150"
      )}
    />
  );
});

export function StepScrubber({
  count,
  index,
  toneAt,
  titleAt,
  onSeek,
  emptyHint,
  className,
  theme = defaultTheme,
  labels,
  groupOf,
}: {
  count: number;
  index: number;
  toneAt?: (i: number) => StepTone;
  titleAt?: (i: number) => string;
  onSeek: (i: number) => void;
  emptyHint?: string;
  className?: string;
  theme?: StepwiseTheme;
  labels?: ScrubberLabels;
  /**
   * Groups consecutive segments into one proportional wrapper — a chapter
   * with sub-chapters spans the width of its whole subtree and only the
   * active inner segment fills, so a chapter reads as "halfway" while its
   * children play. Segments must be group-contiguous (flattenChapters order).
   */
  groupOf?: (i: number) => number;
}) {
  const onKey = (e: React.KeyboardEvent) => {
    if (count === 0) return;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      onSeek(Math.min(count - 1, index + 1));
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      e.stopPropagation();
      onSeek(Math.max(0, index - 1));
    } else if (e.key === "Home") {
      e.preventDefault();
      e.stopPropagation();
      onSeek(0);
    } else if (e.key === "End") {
      e.preventDefault();
      e.stopPropagation();
      onSeek(count - 1);
    }
  };

  if (count === 0) {
    return (
      <div data-stepwise="" className={cn("flex-1 flex items-center min-w-0", className)}>
        {emptyHint && <span className={cn("text-xs font-mono px-2", theme.muted)}>{emptyHint}</span>}
      </div>
    );
  }

  const valueText = labels?.frame ? labels.frame(index) : (titleAt?.(index) ?? `frame ${index + 1} of ${count}`);

  const segment = (i: number) => (
    <Segment key={i} i={i} active={i === index} toneAt={toneAt} titleAt={titleAt} onSeek={onSeek} theme={theme} />
  );

  // Grouped mode: consecutive segments sharing a groupOf value render inside
  // one wrapper whose flex-grow equals its unit count — subtrees occupy
  // proportional width and the group fills segment by segment.
  let rows: ReactNode;
  if (groupOf) {
    const groups: number[][] = [];
    let lastG: number | undefined;
    for (let i = 0; i < count; i++) {
      const g = groupOf(i);
      if (groups.length > 0 && g === lastG) groups[groups.length - 1].push(i);
      else groups.push([i]);
      lastG = g;
    }
    rows = groups.map((units, gi) => (
      <div
        key={gi}
        aria-hidden="true"
        className="flex-1 min-w-[3px] flex gap-[2px] items-center"
        style={{ flexGrow: units.length }}
      >
        {units.map(segment)}
      </div>
    ));
  } else {
    rows = Array.from({ length: count }, (_, i) => segment(i));
  }

  return (
    <div
      data-stepwise=""
      role="slider"
      tabIndex={0}
      aria-label={labels?.scrubber ?? "Frames"}
      aria-valuemin={1}
      aria-valuemax={count}
      aria-valuenow={index + 1}
      aria-valuetext={valueText}
      aria-orientation="horizontal"
      onKeyDown={onKey}
      className={cn(
        "flex-1 flex items-center gap-[3px] min-w-0 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary/60 rounded-sm",
        className
      )}
    >
      {rows}
    </div>
  );
}

export function PlayerBar({
  player,
  toneAt,
  titleAt,
  leading,
  onEmpty,
  emptyHint,
  className,
  theme = defaultTheme,
  groupOf,
  labels,
  live,
  controls = "full",
}: {
  /**
   * "full" (default): ← Play →, then the scrubber. "step": ← scrubber →,
   * no Play button, for timelines the reader drives one step at a time (a
   * walk that stops at every choice, where Play would only run to the next
   * one).
   */
  controls?: "full" | "step";
  player: {
    total: number;
    index: number;
    playing: boolean;
    atEnd: boolean;
    next: (onEmpty?: () => void) => void;
    prev: () => void;
    toggle: (onEmpty?: () => void) => void;
    seek: (frame: number) => void;
    live?: boolean;
    goLive?: () => void;
  };
  toneAt?: (i: number) => StepTone;
  titleAt?: (i: number) => string;
  leading?: ReactNode;
  /**
   * Show the live-edge badge for a following player (`follow` option):
   * "Live" at the edge, "Go live" with the frame count when the reader is
   * behind.
   */
  live?: boolean;
  /** Fired when the user plays/steps with no timeline loaded. */
  onEmpty?: () => void;
  emptyHint?: string;
  className?: string;
  theme?: StepwiseTheme;
  /**
   * Forwarded to the scrubber — group consecutive segments into one
   * proportional wrapper (see StepScrubber).
   */
  groupOf?: (i: number) => number;
  labels?: {
    previous?: string;
    play?: string;
    pause?: string;
    replay?: string;
    next?: string;
    live?: string;
    goLive?: string;
  };
}) {
  const L = {
    previous: labels?.previous ?? "Previous step",
    play: labels?.play ?? "Play",
    pause: labels?.pause ?? "Pause",
    replay: labels?.replay ?? "Replay",
    next: labels?.next ?? "Next step",
    live: labels?.live ?? "Live",
    goLive: labels?.goLive ?? "Go live",
  };
  const behind = Math.max(0, player.total - 1 - Math.max(player.index, 0));
  const playLabel = player.playing ? L.pause : player.total > 0 && player.atEnd ? L.replay : L.play;
  const prevButton = (
    <StepButton variant="ghost" onClick={() => player.prev()} className="h-7 px-2 text-xs" aria-label={L.previous}>
      ←
    </StepButton>
  );
  const nextButton = (
    <StepButton variant="ghost" onClick={() => player.next(onEmpty)} className="h-7 px-2 text-xs" aria-label={L.next}>
      →
    </StepButton>
  );
  const step = controls === "step";

  return (
    <div data-stepwise="" className={cn("flex items-center gap-2 p-2", className)}>
      {leading}
      {prevButton}
      {!step && (
        <>
          <StepButton variant="outline" onClick={() => player.toggle(onEmpty)} className="h-7 px-3.5 text-[11px]">
            {playLabel}
          </StepButton>
          {nextButton}
        </>
      )}
      <StepScrubber
        count={player.total}
        index={player.index}
        toneAt={toneAt}
        titleAt={titleAt}
        onSeek={(i) => player.seek(i)}
        emptyHint={emptyHint}
        theme={theme}
        groupOf={groupOf}
      />
      {step && nextButton}
      <span className={cn("text-[10px] font-mono w-11 text-right shrink-0", theme.muted)}>
        {player.total > 0 ? `${player.index + 1}/${player.total}` : "—"}
      </span>
      {live &&
        (player.live || behind === 0 ? (
          <span role="status" className="flex items-center gap-1 text-[10px] font-mono uppercase text-primary shrink-0">
            <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full bg-primary", player.playing && "motion-safe:animate-pulse")} />
            {L.live}
          </span>
        ) : (
          <StepButton variant="ghost" onClick={() => player.goLive?.()} className="h-7 px-2 text-[10px] font-mono shrink-0">
            {L.goLive} +{behind}
          </StepButton>
        ))}
    </div>
  );
}

// ─── Chapter navigation ──────────────────────────────────────────────────────

export function ChapterNav({
  chapters,
  active,
  onNavigate,
  hint,
  className,
  theme = defaultTheme,
}: {
  chapters: Chapter[];
  active: number;
  onNavigate: (i: number) => void;
  hint?: string;
  className?: string;
  theme?: StepwiseTheme;
}) {
  // Each chapter's place in the flat order, once per chapters array (the
  // first one wins when ids repeat, as findIndex did).
  const flatIndexOf = useMemo(() => {
    const m = new Map<string, number>();
    flattenChapters(chapters).forEach((f, i) => {
      if (!m.has(f.chapter.id)) m.set(f.chapter.id, i);
    });
    return m;
  }, [chapters]);
  // The row scrolls sideways when the chapters don't fit: keep the active
  // one in view, centered, by scrolling the row only (scrollIntoView would
  // also scroll the page, fighting the reader's own scrolling).
  const rowRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const row = rowRef.current;
    const chip = row?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!row || !chip) return;
    const r = row.getBoundingClientRect();
    const c = chip.getBoundingClientRect();
    if (c.left >= r.left && c.right <= r.right) return;
    row.scrollLeft += c.left - r.left - (r.width - c.width) / 2;
  }, [active]);

  const renderRow = (items: Chapter[], depth: number): ReactNode => {
    const indent = "— ".repeat(depth);
    return items.map((chapter) => {
      const flatIndex = flatIndexOf.get(chapter.id) ?? -1;
      const isActive = flatIndex === active;
      return (
        <div key={chapter.id} className={cn("flex items-center", depth > 0 && "gap-1")}>
          <StepButton
            type="button"
            onClick={() => onNavigate(flatIndex)}
            aria-current={isActive ? "true" : undefined}
            title={chapter.hint ?? chapter.label}
            className={cn(
              "flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-[11px] font-mono border transition-colors cursor-pointer whitespace-nowrap",
              depth > 0 && "px-2 text-[10px] border-transparent",
              isActive
                ? depth === 0
                  ? "border-primary/50 text-primary bg-primary/10"
                  : "text-primary bg-primary/5"
                : depth === 0
                  ? "border-transparent text-foreground/50 hover:text-foreground hover:border-white/15"
                  : "text-foreground/45 hover:text-foreground"
            )}
          >
            {depth === 0 && chapter.numbered !== false && (
              <span className={cn("text-[9px]", isActive ? "text-primary/80" : "text-foreground/30")}>
                {String(flatIndex + 1).padStart(2, "0")}
              </span>
            )}
            {depth > 0 && <span className="text-foreground/25">{indent}</span>}
            {chapter.label}
          </StepButton>
          {chapter.children && chapter.children.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">{renderRow(chapter.children, depth + 1)}</div>
          )}
        </div>
      );
    });
  };

  return (
    <nav
      data-stepwise=""
      aria-label="Chapters"
      className={cn(
        "sticky top-20 md:top-24 z-30 rounded-sm shadow-[0_8px_24px_rgba(0,0,0,0.35)]",
        theme.surface,
        className
      )}
    >
      <div className="p-1.5">
        <div ref={rowRef} className="flex items-center gap-1 overflow-x-auto">
          <span className={cn("shrink-0 px-2 text-[9px] font-mono uppercase tracking-widest", theme.muted)}>
            Chapters
          </span>
          {renderRow(chapters, 0)}
        </div>
        {hint && (
          <div className="flex justify-end px-2 pt-1.5">
            <span className={cn("text-[10px] font-mono hidden md:inline", theme.muted)}>{hint}</span>
          </div>
        )}
      </div>
    </nav>
  );
}

// ─── Lesson pager (cross-page chapter navigation) ────────────────────────────

export function LessonPager({
  prev,
  next,
  onNavigate,
  className,
  labels,
}: {
  prev?: { label: string; hint?: string };
  next?: { label: string; hint?: string };
  onNavigate: (dir: "prev" | "next") => void;
  className?: string;
  labels?: { previous?: string; next?: string };
}) {
  return (
    <div data-stepwise="" className={cn("flex items-center gap-2", className)}>
      <StepButton
        variant="outline"
        onClick={() => onNavigate("prev")}
        disabled={!prev}
        title={prev?.hint ?? prev?.label}
        className="h-9 px-3 text-[11px]"
        aria-label={prev ? `${labels?.previous ?? "Previous lesson"}: ${prev.label}` : "No previous lesson"}
      >
        ← {prev?.label ?? "—"}
      </StepButton>
      <StepButton
        variant="outline"
        onClick={() => onNavigate("next")}
        disabled={!next}
        title={next?.hint ?? next?.label}
        className="h-9 px-3 text-[11px] ml-auto"
        aria-label={next ? `${labels?.next ?? "Next lesson"}: ${next.label}` : "No next lesson"}
      >
        {next?.label ?? "—"} →
      </StepButton>
    </div>
  );
}

// ─── Guided tour ─────────────────────────────────────────────────────────────

// Both tour parts are `position: fixed` and portal to <body>: rendered in
// place, a filtered or transformed ancestor (a sticky header with
// backdrop-blur, a common home for a "Take the tour" button) becomes their
// containing block and the card lands off-screen. Portals only after mount
// (SSR-safe), like the glossary tooltip and ShortcutsDialog.
function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}

export function TourSpotlight({
  target,
  theme = defaultTheme,
}: {
  target: string | null;
  theme?: StepwiseTheme;
}) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  const mounted = useMounted();

  useEffect(() => {
    if (!target) {
      setRect(null);
      return;
    }
    // The target may not exist yet (conditional rendering downstream) — poll
    // until it appears, then track it frame by frame. If it is replaced (a
    // re-keyed React subtree, an HTMX or Turbo swap), the old node is
    // detached: look the target up again rather than track a node at 0,0.
    let el: Element | null = null;
    let scrolled = false;
    let raf = 0;
    let last = "";
    const tick = () => {
      if (el && !el.isConnected) el = null;
      if (!el) {
        // Resolve by DOM id first (most common), then by data-tour attribute.
        el = document.getElementById(target) ?? document.querySelector(`[data-tour="${target}"]`);
        if (el && !scrolled) {
          scrolled = true;
          el.scrollIntoView({ block: "center", behavior: "smooth", inline: "nearest" });
        }
      }
      if (el) {
        const r = el.getBoundingClientRect();
        const key = [r.top, r.left, r.width, r.height].map((n) => Math.round(n)).join(",");
        if (key !== last) {
          last = key;
          setRect(r);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  if (!rect || !mounted) return null;
  const pad = 6;
  return createPortal(
    <div data-stepwise="" className="fixed inset-0 z-40 pointer-events-none">
      <div
        className={cn("absolute", theme.spotlight)}
        style={{
          top: rect.top - pad,
          left: rect.left - pad,
          width: rect.width + pad * 2,
          height: rect.height + pad * 2,
          boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)",
        }}
      />
    </div>,
    document.body
  );
}

export function TourCard({
  step,
  index,
  total,
  onNext,
  onBack,
  onEnd,
  labels,
  className,
  theme = defaultTheme,
  nextDisabled = false,
  feedback,
}: {
  step: TourStepInput;
  index: number;
  total: number;
  onNext: () => void;
  onBack: () => void;
  onEnd: () => void;
  labels?: {
    title?: string;
    back?: string;
    next?: string;
    finish?: string;
    end?: string;
  };
  className?: string;
  theme?: StepwiseTheme;
  /** Disable the primary (Next/Finish) button — pair with tour.blocked. */
  nextDisabled?: boolean;
  /** Gate feedback ("Stage a file first") — pair with tour.feedback. Announced politely. */
  feedback?: ReactNode;
}) {
  const L = {
    title: labels?.title ?? "Guided tour",
    back: labels?.back ?? "Back",
    next: labels?.next ?? "Next",
    finish: labels?.finish ?? "Finish",
    end: labels?.end ?? "End tour",
  };
  const mounted = useMounted();
  // Armed once the portal has rendered, so the trap finds its container.
  const trapRef = useFocusTrap(mounted);

  if (!mounted) return null;
  return createPortal(
    <div
      ref={trapRef}
      data-stepwise=""
      role="dialog"
      aria-modal="true"
      aria-label={`${L.title} · ${index + 1}/${total}`}
      tabIndex={-1}
      className={cn(
        "fixed bottom-6 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,26rem)] rounded-sm p-4 outline-none",
        theme.surface,
        "border-primary/30 bg-background/95 shadow-2xl",
        className
      )}
    >
      <div className="flex items-center justify-between mb-2">
        <span className="text-[10px] font-mono uppercase tracking-widest text-primary/70">
          {L.title} · {index + 1}/{total}
        </span>
        <StepButton
          type="button"
          onClick={onEnd}
          aria-label={L.end}
          className="text-foreground/40 hover:text-foreground cursor-pointer leading-none"
        >
          ×
        </StepButton>
      </div>
      <p className="text-sm font-bold text-foreground/95 mb-1.5">{step.title}</p>
      <div className="text-[12px] font-mono text-foreground/70 leading-relaxed">{step.body}</div>
      {step.waitHint && <p className="text-[11px] font-mono text-accent mt-2 animate-pulse">{step.waitHint}</p>}
      <div aria-live="polite">
        {feedback != null && feedback !== false && (
          <p className="text-[11px] font-mono text-foreground/70 mt-2">{feedback}</p>
        )}
      </div>
      <div className="flex items-center gap-2 mt-3 pt-3 border-t border-white/10">
        <StepButton variant="outline" onClick={onBack} disabled={index === 0} className="h-7 px-3 text-[11px]">
          {L.back}
        </StepButton>
        <StepButton
          variant="primary"
          onClick={onNext}
          disabled={nextDisabled}
          className="h-7 px-4 text-[11px] ml-auto"
        >
          {index === total - 1 ? L.finish : L.next}
        </StepButton>
      </div>
    </div>,
    document.body
  );
}

// ─── Shortcuts dialog ────────────────────────────────────────────────────────

export function ShortcutsDialog({
  open,
  onClose,
  items,
  title = "Keyboard shortcuts",
  className,
  theme = defaultTheme,
}: {
  open: boolean;
  onClose: () => void;
  items: ShortcutItem[];
  title?: string;
  className?: string;
  theme?: StepwiseTheme;
}) {
  // SSR-safe portal: render only after mount (invariant: no portals during
  // SSR), and hooks run unconditionally before the early return.
  const mounted = useMounted();
  const trapRef = useFocusTrap(open);

  // Escape closes from anywhere; Tab containment comes from the focus trap.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !mounted) return null;

  return createPortal(
    <div
      data-stepwise=""
      className={cn("fixed inset-0 z-50 flex items-center justify-center p-4", theme.overlay, className)}
      onClick={onClose}
    >
      <div
        ref={trapRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "w-full max-w-md rounded-sm p-5 shadow-2xl outline-none",
          theme.surface,
          "border-white/15 bg-card"
        )}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg text-primary">{title}</h3>
          <StepButton
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts"
            className="text-foreground/40 hover:text-foreground cursor-pointer leading-none text-lg"
          >
            ×
          </StepButton>
        </div>
        <dl className="space-y-2">
          {items.map((s) => (
            <div key={s.keys} className="flex items-center justify-between gap-4">
              <dt>
                <kbd className={theme.kbd}>{s.keys}</kbd>
              </dt>
              <dd className="font-mono text-[11px] text-foreground/60 text-right">{s.action}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>,
    document.body
  );
}

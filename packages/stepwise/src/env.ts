"use client";

import { useEffect, useLayoutEffect } from "react";

// Client-only environment helpers, shared by the hooks and the kit. Internal:
// no entry exports this module, and nothing in ./core imports it.

/** Dev builds: warnings that production bundles drop. */
export const isDev = typeof process !== "undefined" && process.env?.NODE_ENV !== "production";

/** useLayoutEffect in the browser, useEffect on the server (no SSR warning). */
export const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

import { precomputed } from "@sphynxoid/stepwise/kit/mdx";
import { binarySearch } from "@/lib/binary-search.explainer";
import { BinarySearchClient } from "./binary-search-player";

// The server wrapper (no "use client"): the trace is computed where the page
// renders and handed to the client as JSON, so hydration doesn't re-run the
// search, and a broken definition fails `next build` instead of the page.
export const BinarySearch = precomputed(binarySearch, BinarySearchClient);

# Interactive article: Vite + MDX (no server)

A short MDX article with a counting explainer from the
[`@sphynxoid/stepwise`](https://stepwise.thesphynx.net) authoring kit
(`/core`, `/kit`, experimental), built with Vite and `@mdx-js/rollup`. No
Tailwind (the precompiled `styles.css`), no server.

```bash
npm install
npm run dev
```

## The no-server path

On a host that renders on the server (Next.js, see `examples/next-mdx`), a
`precomputed` wrapper runs the definition there and ships the trace as JSON.
Here nothing renders on a server, so there is no wrapper: the component from
`createExplainer` computes the trace in the browser, and that is all an
article needs.

| Path | What |
|---|---|
| `src/count.explainer.ts` | The definition: the counting simulation, the default input (`{ n: 5 }`), its link format |
| `src/count-view.tsx` | The view (one dot per number, a "One more" button) and `createExplainer` |
| `src/article.mdx` | The article: `<Count id="intro" />`, then `<Count id="eight" n={8}>` with its own layout |
| `src/main.tsx` | `styles.css`, and the MDX components: `stepwiseComponents` (the parts) plus `Count` |
| `vite.config.ts` | `@mdx-js/rollup` before the React plugin |

`n={8}` overrides one field of the default input. Every explainer on the page
has its own `id`, so each keeps its frame and input in the URL under its own
keys (`#intro.frame=3&intro.in=6`).

`stepwiseComponents` comes from `@sphynxoid/stepwise/kit/mdx`, which is a
plain module (no `"use client"`, nothing server-only) that also runs in the
browser, so importing it in a browser-only app is fine.

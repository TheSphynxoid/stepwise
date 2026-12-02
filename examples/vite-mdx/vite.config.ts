import mdx from "@mdx-js/rollup";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// MDX runs first ("pre"), so the React plugin sees the JSX it compiles to.
export default defineConfig({
  plugins: [{ enforce: "pre", ...mdx() }, react({ include: /\.(mdx|tsx?)$/ })],
});

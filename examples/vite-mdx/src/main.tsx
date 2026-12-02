import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { stepwiseComponents } from "@sphynxoid/stepwise/kit/mdx";
// No Tailwind here: the precompiled stylesheet styles every stepwise component.
import "@sphynxoid/stepwise/styles.css";
import "./app.css";
import Article from "./article.mdx";
import { Count } from "./count-view";

// The article gets the kit's parts and the explainer as MDX components, so it
// renders tags without importing anything.
const components = { ...stepwiseComponents, Count };

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <main className="article">
      <Article components={components} />
    </main>
  </StrictMode>,
);

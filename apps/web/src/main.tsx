import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";

// The real app self-hosts its fonts. The demo build loads them from Google Fonts instead
// (added to index.html by vite.config.ts) so it ships no third-party font files.
if (import.meta.env.VITE_DEMO !== "true") void import("./fonts.css");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

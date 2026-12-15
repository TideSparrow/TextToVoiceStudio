import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { QuickReadOrbApp } from "./components/QuickReadOrbApp";

const isQuickReadWindow =
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("window") === "quick-read";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {isQuickReadWindow ? <QuickReadOrbApp /> : <App />}
  </StrictMode>
);

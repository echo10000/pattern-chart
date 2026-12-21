import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import TradingApp from "@/components/TradingApp";
import "@/app/globals.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error("Missing #root element");
}

createRoot(root).render(
  <StrictMode>
    <TradingApp />
  </StrictMode>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    const swUrl = new URL("sw.js", window.location.href);
    void navigator.serviceWorker.register(swUrl, { scope: "./" });
  });
}

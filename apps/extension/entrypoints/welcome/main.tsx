import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../sidepanel/style.css";
import { StoreProvider } from "@/lib/store";
import { Welcome } from "@/components/Welcome";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <StoreProvider>
      <Welcome />
    </StoreProvider>
  </StrictMode>,
);

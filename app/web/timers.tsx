import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { TimersScreen } from "@/components/timers-screen";
import { TooltipProvider } from "@/components/ui/tooltip";
import "@/styles.css";

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <TooltipProvider>
      <TimersScreen />
    </TooltipProvider>
  </StrictMode>,
);

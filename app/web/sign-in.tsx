import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { SignInScreen } from "@/components/sign-in-screen";
import "@/styles.css";

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <SignInScreen />
  </StrictMode>,
);

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { tsconfigPaths: true },
  build: {
    outDir: "../dist/web",
    emptyOutDir: true,
    // One HTML page per screen.
    rolldownOptions: { input: ["sign-in.html", "timers.html"] },
  },
});

import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: { dedupe: ["react", "react-dom"] },
  // Every plain word can be a name, and with it a page of this site.
  build: { assetsDir: "_assets" },
  server: { port: 5191 },
  test: { environment: "jsdom", include: ["src/**/*.test.{ts,tsx}"] }
});

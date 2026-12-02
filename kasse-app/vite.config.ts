import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

// Rechenlogik und Bon-Layout kommen aus der Website (../src/lib), damit beide gleich rechnen.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@shared": fileURLToPath(new URL("../src/lib", import.meta.url)) },
  },
  clearScreen: false,
  server: { port: 1420, strictPort: true, fs: { allow: [".."] } },
  envPrefix: ["VITE_", "TAURI_ENV_*"],
  build: { target: "es2021", outDir: "dist", chunkSizeWarningLimit: 1500 },
});

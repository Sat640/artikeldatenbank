import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

// Rechenlogik und Bon-Layout kommen aus der Website (../src/lib), damit beide gleich rechnen.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  resolve: {
    alias: { "@shared": fileURLToPath(new URL("../src/lib", import.meta.url)) },
  },
  // eigene (leere) PostCSS-Konfiguration, sonst greift Vite auf die der Website im Elternordner zu
  css: { postcss: {} },
  clearScreen: false,
  server: { port: 1420, strictPort: true, fs: { allow: [".."] } },
  envPrefix: ["VITE_", "TAURI_ENV_*"],
  build: { target: "es2021", outDir: "dist", chunkSizeWarningLimit: 1500 },
});

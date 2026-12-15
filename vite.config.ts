import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    target: "es2020",
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 1100,
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (!id.includes("node_modules")) return;
          if (id.includes("maplibre")) return "maplibre";
          if (id.includes("leaflet")) return "leaflet";
          if (id.includes("react")) return "react";
        },
      },
    },
  },
  test: { environment: "node" },
});

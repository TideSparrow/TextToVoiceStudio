import { defineConfig } from "vite";

export default defineConfig({
  build: {
    lib: {
      entry: "src/index.ts",
      name: "EdgeTtsPlayer",
      fileName: (format) =>
        format === "es" ? "edge-tts-player.js" : "edge-tts-player.umd.cjs",
      formats: ["es", "umd"],
    },
    sourcemap: true,
    minify: "esbuild",
  },
});

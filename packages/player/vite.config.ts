import { defineConfig } from "vite";

export default defineConfig({
  build: {
    lib: {
      entry: "src/index.ts",
      name: "VoxFoundryPlayer",
      fileName: (format) =>
        format === "es" ? "voxfoundry-player.js" : "voxfoundry-player.umd.cjs",
      formats: ["es", "umd"],
    },
    sourcemap: true,
    minify: "esbuild",
  },
});

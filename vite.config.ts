import { defineConfig } from "vite";

export default defineConfig({
  base: "/FrameIt/",
  build: {
    outDir: "dist",
  },
  server: {
    open: "/FrameIt/",
  },
});

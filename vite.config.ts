import fs from "node:fs";
import path from "path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";
import { mochaPlugins } from "@getmocha/vite-plugins";

/**
 * `virtual:np-icons`: path data for the icons listed in components/ui/icon-names.ts, read from the
 * official `@material-symbols/svg-400` package at build time. Only listed icons are bundled.
 */
function npIcons(): Plugin {
  const virtualId = "virtual:np-icons";
  const resolvedId = "\0" + virtualId;
  const namesFile = path.resolve(__dirname, "src/react-app/components/ui/icon-names.ts");
  const svgDir = path.resolve(__dirname, "node_modules/@material-symbols/svg-400/outlined");

  const readPath = (file: string, name: string) => {
    if (!fs.existsSync(file)) {
      throw new Error(`[np-icons] "${name}" is not a Material Symbols icon (missing ${path.basename(file)}). Check icon-names.ts.`);
    }
    const paths = [...fs.readFileSync(file, "utf8").matchAll(/<path[^>]*\sd="([^"]+)"/g)];
    if (paths.length !== 1) throw new Error(`[np-icons] "${name}" has ${paths.length} <path> elements, expected 1.`);
    return paths[0][1];
  };

  return {
    name: "np-icons",
    resolveId(id) {
      return id === virtualId ? resolvedId : null;
    },
    load(id) {
      if (id !== resolvedId) return null;
      this.addWatchFile(namesFile);
      const source = fs.readFileSync(namesFile, "utf8");
      const list = source.match(/ICON_NAMES\s*=\s*\[([\s\S]*?)\]\s*as const/);
      if (!list) throw new Error("[np-icons] could not find ICON_NAMES in icon-names.ts");
      const names = [...list[1].replace(/\/\/.*$/gm, "").matchAll(/['"]([a-z0-9_]+)['"]/g)].map((m) => m[1]);
      const outlined: Record<string, string> = {};
      const filled: Record<string, string> = {};
      for (const name of names) {
        outlined[name] = readPath(path.join(svgDir, `${name}.svg`), name);
        filled[name] = readPath(path.join(svgDir, `${name}-fill.svg`), name);
      }
      return `export const outlined = ${JSON.stringify(outlined)};\nexport const filled = ${JSON.stringify(filled)};\n`;
    },
  };
}

export default defineConfig({
  base: '/merchant/',
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  plugins: [...mochaPlugins(process.env as any), npIcons(), react(), cloudflare()],
  server: {
    allowedHosts: true,
  },
  build: {
    // Split vendors into separate cached chunks
    rollupOptions: {
      output: {
        manualChunks: {
          "vendor-react":     ["react", "react-dom", "react-router"],
          "vendor-charts":    ["recharts"],
          "vendor-animation": ["framer-motion"],
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});

import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import pkg from "./package.json" with { type: "json" };

/** The browsers the widget supports (see build.target). */
export const BROWSERS = ["chrome90", "edge90", "firefox94", "safari15.4"];

/** Set by scripts/pin.mjs, which builds the never-changing /v/<version>/flooper.js. */
const PINNED = process.env.FLOOPER_PIN === "1";

export default defineConfig({
  define: {
    __PINNED__: JSON.stringify(PINNED),
    __SDK_VERSION__: JSON.stringify(pkg.version),
    __DEFAULT_API_URL__: JSON.stringify(process.env.FLOOPER_API_URL ?? "http://localhost:8787"),
  },
  plugins: [compactIcons(), shortCssVariables(), compactTemplate()],
  // `pnpm dev` serves index.html: a fake personal site for trying the widget.
  server: { port: 5174, strictPort: true },
  build: {
    // Two builds of the same code:
    //   flooper.js   IIFE for <script> tags; exposes window.Flooper and auto-inits
    //   flooper.mjs  ES module for bundlers: import { init } from "@flooper/sdk"
    lib: {
      entry: "src/index.ts",
      name: "Flooper",
      formats: PINNED ? ["iife"] : ["iife", "es"],
      fileName: (format) => (format === "es" ? "flooper.mjs" : "flooper.js"),
    },
    // The browsers the widget runs in: its CSS already needs :focus-visible
    // and :is() (Safari 15.4, 2022). So no fallbacks only older ones would use:
    // for the CSS, every :is() rule repeated as :-webkit-any(), rule lists
    // split around :focus-visible and a -moz- prefix (about 30 bytes gzipped);
    // for the script, class fields rewritten through helper functions. The
    // script targets a language level (ES2022, all of which it uses those
    // browsers have) rather than the browser list, which would also rewrite
    // every ?. to work around a Chrome 90 bug.
    ...(PINNED && {
      outDir: `../../apps/portal/public/v/${pkg.version}`,
      emptyOutDir: false,
      // Or the public folder of the SDK's own, if it ever gets one, comes too.
      copyPublicDir: false,
    }),
    // For whoever opens the script to see what it is, often an AI agent. Added
    // after minifying, which drops comments.
    rolldownOptions: {
      output: { postBanner: "/*! https://flooper.app/llms.txt */" },
    },
    target: "es2022",
    cssTarget: BROWSERS,
    sourcemap: true,
    // Terser over Vite's default (esbuild): slower, but it squeezes out a few
    // hundred more bytes, and the widget has a 10 KB budget (scripts/check-size.mjs).
    minify: "terser",
    terserOptions: { compress: { passes: 2 }, format: { comments: false } },
  },
  test: {
    environment: "happy-dom",
  },
});

/**
 * The widget's CSS keeps readable custom property names (--border-strong,
 * --launcher-shadow...); the shipped file gets short ones (--a, --b...), which
 * is worth about 60 bytes of the 10 KB budget. Only widget.css's own
 * variables, all defined on its :host, and no code reads them by name.
 */
function shortCssVariables(): Plugin {
  return {
    name: "short-css-variables",
    enforce: "pre",
    transform(code, id) {
      if (!/[\\/]ui[\\/]widget\.css/.test(id)) return null;
      // Longest first, so --surface-raised isn't caught as --surface.
      const names = [...new Set(code.match(/--[a-z][\w-]*/g) ?? [])].sort(
        (a, b) => b.length - a.length,
      );
      let out = code;
      names.forEach((name, i) => {
        out = out.replace(new RegExp(`${name}(?![\\w-])`, "g"), `--${i.toString(36)}`);
      });
      return out;
    },
  };
}

/**
 * Lucide's icons arrive as pretty-printed SVG strings. Squeeze them before they
 * ship: one line, no xmlns (HTML parsing puts <svg> in the SVG namespace
 * anyway), no width/height or fill/stroke (widget.css sizes and draws every
 * svg.lucide) and just the shared "lucide" class. A few hundred bytes the 10 KB budget can use.
 */
function compactIcons(): Plugin {
  return {
    name: "compact-lucide-icons",
    transform(code, id) {
      if (!/lucide-static[\\/].*icons[\\/]/.test(id)) return null;
      return code.replace(/`([^`]*)`/, (_, svg: string) =>
        JSON.stringify(
          svg
            .trim()
            .replace(/\s*\n\s*/g, " ")
            // widget.css draws every svg.lucide (fill, stroke and its width, caps, joins).
            .replace(/ (xmlns|width|height|fill|stroke[a-z-]*)="[^"]*"/g, "")
            .replace(/class="lucide [^"]*"/, 'class="lucide"')
            .replace(/ ?(\/?>) ?/g, "$1"),
        ),
      );
    },
  };
}

/**
 * The widget's HTML is indented to be read. A run of whitespace renders like a
 * single newline, so ship just that: room the 10 KB budget can use.
 */
function compactTemplate(): Plugin {
  return {
    name: "compact-widget-template",
    enforce: "pre",
    transform(code, id) {
      if (!/[\\/]ui[\\/]widget\.ts$/.test(id)) return null;
      return code.replace(/return `<style>[\s\S]*?`;/, (html) => html.replace(/\n\s+/g, "\n"));
    },
  };
}

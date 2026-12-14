// Builds the current version of the widget as a file that never changes:
// apps/portal/public/v/<version>/flooper.js, committed so no later build can
// alter it. Sites load it with an integrity hash. To ship a fix, raise the
// version in package.json and pin again; old versions stay.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const { version } = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
const file = new URL(`../../../apps/portal/public/v/${version}/flooper.js`, import.meta.url);

if (existsSync(file)) {
  console.error(`v${version} is already pinned. Raise the version in package.json first.`);
  process.exit(1);
}

process.env.FLOOPER_PIN = "1";
process.env.FLOOPER_API_URL = "https://flooper.app";
const { build } = await import("vite");
await build({ root: fileURLToPath(root) });

const hash = createHash("sha384").update(readFileSync(file)).digest("base64");
console.log(`\nPinned v${version}. Add to apps/portal/public/llms.txt:\n  sha384-${hash}`);

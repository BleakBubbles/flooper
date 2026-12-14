// A pinned widget's bytes must never change: sites' integrity hashes would stop
// matching and the widget would vanish from them. Each one's hash has to be the
// one published in llms.txt.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";

const site = new URL("../../../apps/portal/public/", import.meta.url);
const published = readFileSync(new URL("llms.txt", site), "utf8");

for (const version of readdirSync(new URL("v/", site))) {
  const bytes = readFileSync(new URL(`v/${version}/flooper.js`, site));
  const hash = `sha384-${createHash("sha384").update(bytes).digest("base64")}`;
  if (!published.includes(hash)) {
    console.error(`v/${version}/flooper.js is ${hash}, which llms.txt doesn't list.`);
    process.exit(1);
  }
  console.log(`v/${version}/flooper.js matches llms.txt`);
}

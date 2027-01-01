// Adds the AI Hub panel to a copy of Home Base's page.
//   node homebase/apply.mjs <home-base.html> <out.html>
// It changes three spots and nothing else: the styles, one block of script, and one line on the AI team page.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const [src, out] = process.argv.slice(2);
if (!src || !out) throw new Error("Usage: node homebase/apply.mjs <home-base.html> <out.html>");
let html = readFileSync(src, "utf8");
if (html.includes("function hubPanels()")) throw new Error("This copy already has the AI Hub panel.");

const once = (needle, label) => {
  const n = html.split(needle).length - 1;
  if (n !== 1) throw new Error(`Expected exactly one "${label}" in Home Base, found ${n}. Home Base changed: update apply.mjs before publishing.`);
};
const css = readFileSync(path.join(here, "ai-hub-panel.css"), "utf8");
const js = readFileSync(path.join(here, "ai-hub-panel.js"), "utf8");

const STYLE_END = "</style>";
const BLOCK_ANCHOR = 'const AIS = [["Grok"';
const PAGE_ANCHOR = 'return [head("AI team", "Grok, ChatGPT and Muse Spark, working from one place"),';
once(STYLE_END, "closing style tag");
once(BLOCK_ANCHOR, "AI team app list");
once(PAGE_ANCHOR, "AI team page heading");

html = html.replace(STYLE_END, () => css + STYLE_END);
html = html.replace(BLOCK_ANCHOR, () => js + BLOCK_ANCHOR);
html = html.replace(PAGE_ANCHOR, () => PAGE_ANCHOR + "\n      hubPanels(),");
writeFileSync(out, html);
console.log(`Wrote ${out}: ${html.split("\n").length} lines.`);

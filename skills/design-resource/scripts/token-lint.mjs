#!/usr/bin/env node
// Zero-dependency static lint for design prototypes: values that bypass the design system,
// and selectors re-declared across many files (stacked override layers). Node >= 18.
import fs from "node:fs";
import path from "node:path";

const HELP = `Usage: node token-lint.mjs [options] <file|dir> [...]

Scans .css and inline <style> in .html/.htm. Reports, per file:
  raw colors      hex / rgb() / hsl() literals outside custom-property declarations
  raw font sizes  font-size / font with px|rem|em literals instead of var(--…)
  raw radii       border-radius px literals (0 and 50%/9999px pills are allowed)
  !important      count
and across files:
  override layers selectors declared in >= --layers files (default 3) — the same component patched
                  in several places; fold the winning rules back into the component's owner file
  patch-named     file names that look like dated/patch layers (e.g. *-20241231.css, *-fix.css, overhaul*)

Options:
  --tokens <file>   Token source (CSS custom properties or JSON); its own literals are not reported.
  --layers <n>      Cross-file threshold for override layers (default 3).
  --fail-on-raw     Exit 1 if any raw color / font size / radius is found (use on new or changed files).
  --json            Print JSON instead of Markdown.
  --help            Show this help.

Exit codes: 0 ok | 1 --fail-on-raw and raw values found | 2 usage error.`;

function parseArgs(argv) {
  const a = { paths: [], layers: 3, failOnRaw: false, json: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const val = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`Missing value for ${k}`);
      return v;
    };
    if (k === "--tokens") a.tokens = val();
    else if (k === "--layers") {
      a.layers = Number.parseInt(val(), 10);
      if (!(a.layers >= 2)) throw new Error("--layers must be >= 2");
    } else if (k === "--fail-on-raw") a.failOnRaw = true;
    else if (k === "--json") a.json = true;
    else if (k === "--help" || k === "-h") a.help = true;
    else if (k.startsWith("--")) throw new Error(`Unknown option: ${k}`);
    else a.paths.push(k);
  }
  return a;
}

const SKIP_DIRS = new Set(["node_modules", ".git", ".capture", "output", "dist", "build"]);
function collect(p, out) {
  let st;
  try {
    st = fs.statSync(p);
  } catch {
    throw new Error(`Not found: ${p}`);
  }
  if (st.isDirectory()) {
    for (const n of fs.readdirSync(p)) if (!SKIP_DIRS.has(n) && !n.startsWith(".")) collect(path.join(p, n), out);
  } else if (/\.(css|html?)$/i.test(p)) out.push(path.resolve(p));
}

function cssOf(file) {
  const src = fs.readFileSync(file, "utf8");
  if (/\.css$/i.test(file)) return src;
  return [...src.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
}

// Minimal CSS walker: yields { selector, body } for style rules, descending into @media/@supports/@layer.
function* rules(css) {
  const s = css.replace(/\/\*[\s\S]*?\*\//g, "");
  let i = 0;
  function* block(end) {
    let start = i;
    while (i < end) {
      const ch = s[i];
      if (ch === "{") {
        const prelude = s.slice(start, i).trim();
        let depth = 1;
        const open = ++i;
        while (i < end && depth) {
          if (s[i] === "{") depth++;
          else if (s[i] === "}") depth--;
          i++;
        }
        const inner = s.slice(open, i - 1);
        if (/^@(media|supports|layer|container|document)\b/i.test(prelude)) {
          const save = i;
          i = open;
          yield* block(save - 1);
          i = save;
        } else if (!prelude.startsWith("@")) yield { selector: prelude, body: inner };
        start = i;
      } else if (ch === ";" && s.slice(start, i).trim().startsWith("@")) {
        start = ++i;
      } else i++;
    }
  }
  yield* block(s.length);
}

const COLOR_RE = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/gi;
function lintFile(file, isTokens) {
  const r = { file, colors: 0, fontSizes: 0, radii: 0, important: 0, samples: [], selectors: new Set() };
  for (const { selector, body } of rules(cssOf(file))) {
    for (const sel of selector.split(",").map((x) => x.trim().replace(/\s+/g, " ")).filter(Boolean)) {
      if (!/^(:root|html|body|\*)$/.test(sel) && !/^\[data-(theme|mode)/.test(sel)) r.selectors.add(sel);
    }
    for (const decl of body.split(";")) {
      const c = decl.indexOf(":");
      if (c < 0) continue;
      const prop = decl.slice(0, c).trim().toLowerCase();
      const value = decl.slice(c + 1).trim();
      if (/!important/i.test(value)) r.important++;
      if (isTokens || prop.startsWith("--")) continue;
      const noVar = value.replace(/var\([^()]*(?:\([^()]*\)[^()]*)*\)/g, "");
      const nColors = (noVar.match(COLOR_RE) || []).length;
      if (nColors) {
        r.colors += nColors;
        if (r.samples.length < 6) r.samples.push(`${sel1(selector)} { ${prop}: ${value.slice(0, 60)} }`);
      }
      if ((prop === "font-size" || prop === "font") && /\b\d*\.?\d+(px|rem|em)\b/.test(noVar)) {
        r.fontSizes++;
        if (r.samples.length < 6) r.samples.push(`${sel1(selector)} { ${prop}: ${value.slice(0, 60)} }`);
      }
      if (/^border(-(top|bottom)-(left|right))?-radius$/.test(prop)) {
        const px = [...noVar.matchAll(/(\d*\.?\d+)px/g)].map((m) => Number(m[1]));
        if (px.some((v) => v > 0 && v < 999)) {
          r.radii++;
          if (r.samples.length < 6) r.samples.push(`${sel1(selector)} { ${prop}: ${value.slice(0, 60)} }`);
        }
      }
    }
  }
  return r;
}
const sel1 = (s) => s.split(",")[0].trim().slice(0, 50);
const PATCH_NAME = /(?:^|[-_.])(?:19|20)\d{6}(?=[-_.]|$)|(?:^|[-_.])(?:fix|fixes|patch|hotfix|override|overrides|polish|overhaul|upgrade|v\d+)(?=[-_.]|$)/i;

function main() {
  let a;
  try {
    a = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(String(e.message));
    console.error("Run with --help for usage.");
    process.exit(2);
  }
  if (a.help) return console.log(HELP);
  if (!a.paths.length) {
    console.error("No files or directories given. Run with --help for usage.");
    process.exit(2);
  }
  const files = [];
  try {
    for (const p of a.paths) collect(p, files);
    if (a.tokens && !fs.existsSync(a.tokens)) throw new Error(`Token file not found: ${a.tokens}`);
  } catch (e) {
    console.error(String(e.message));
    process.exit(2);
  }
  const tokAbs = a.tokens ? path.resolve(a.tokens) : null;
  const results = [...new Set(files)].map((f) => lintFile(f, f === tokAbs || (!tokAbs && /token/i.test(path.basename(f)))));
  const owners = new Map();
  for (const r of results) for (const s of r.selectors) (owners.get(s) || owners.set(s, []).get(s)).push(path.basename(r.file));
  const layers = [...owners].filter(([, fs2]) => fs2.length >= a.layers).sort((x, y) => y[1].length - x[1].length);
  const patchNamed = results.map((r) => path.basename(r.file)).filter((n) => PATCH_NAME.test(n.replace(/\.(css|html?)$/i, "")));
  const total = results.reduce((t, r) => ({ colors: t.colors + r.colors, fontSizes: t.fontSizes + r.fontSizes, radii: t.radii + r.radii, important: t.important + r.important }), { colors: 0, fontSizes: 0, radii: 0, important: 0 });
  const rawTotal = total.colors + total.fontSizes + total.radii;

  if (a.json) {
    console.log(JSON.stringify({ tool: "token-lint", files: results.map(({ selectors, ...r }) => ({ ...r, selectors: selectors.size })), total, overrideLayers: layers.map(([s, f]) => ({ selector: s, files: f })), patchNamed }, null, 2));
  } else {
    const L = [`# Token lint`, ``, `${results.length} file(s) · raw colors ${total.colors} · raw font sizes ${total.fontSizes} · raw radii ${total.radii} · !important ${total.important}`, ``, `| file | colors | font sizes | radii | !important |`, `|---|---|---|---|---|`];
    for (const r of results.filter((x) => x.colors + x.fontSizes + x.radii + x.important).sort((x, y) => y.colors + y.fontSizes + y.radii - (x.colors + x.fontSizes + x.radii)).slice(0, 40)) {
      L.push(`| ${path.basename(r.file)} | ${r.colors} | ${r.fontSizes} | ${r.radii} | ${r.important} |`);
    }
    const samples = results.flatMap((r) => r.samples.map((s) => `${path.basename(r.file)}: ${s}`)).slice(0, 12);
    if (samples.length) L.push(``, `Samples:`, ...samples.map((s) => `- \`${s.replace(/`/g, "'")}\``));
    L.push(``, `## Override layers (selector declared in ≥${a.layers} files): ${layers.length}`);
    for (const [s, f] of layers.slice(0, 25)) L.push(`- \`${s.replace(/`/g, "'")}\` × ${f.length}: ${[...new Set(f)].join(", ")}`);
    if (patchNamed.length) L.push(``, `## Patch-named files: ${patchNamed.length}`, patchNamed.map((n) => `\`${n}\``).join(", "));
    L.push(``, `Fix order: add the missing token → reference it; fold override layers into the component's owner file; delete emptied patch files.`);
    console.log(L.join("\n"));
  }
  if (a.failOnRaw && rawTotal > 0) process.exit(1);
}

main();

#!/usr/bin/env node
// Zero-dependency static lint for design prototypes: values that bypass the design system,
// and selectors re-declared across many files (stacked override layers). Node >= 18.
import fs from "node:fs";
import path from "node:path";

const HELP = `Usage: node token-lint.mjs [options] <file|dir> [...]

Quick examples:
  node token-lint.mjs --tokens prototype/tokens.css --fail-on-raw prototype/page.html prototype/app.css
  node token-lint.mjs --tokens prototype/tokens.css --json prototype/

Scans .css, inline <style>, and non-SVG inline style="..." in .html/.htm. Reports, per file:
  raw colors      hex / rgb() / hsl() / hwb() / oklch() / lab() / color(...) literals outside --* declarations
  raw font sizes  font-size / font with px|rem|em literals instead of var(--…)
  raw radii       border-radius (incl. logical corners) px|rem|em literals (0, 50% and >=999px/>=99rem pills allowed)
  undefined vars  unguarded var(--name) not declared in --tokens or any scanned file (optional fallback hooks exempt)
  !important      count (reported; does not by itself fail --fail-on-raw)
and across files:
  override layers selectors declared in >= --layers files (default 3) — the same component patched
                  in several places; fold the winning rules back into the component's owner file
  patch-named     file names that look like dated/patch layers (e.g. *-20241231.css, *-fix.css, overhaul*)

Exemptions: --* declarations, token source file itself, <svg> subtrees, url(...) & var(--opt, fallback) outer hooks.

Options:
  --tokens <file>   Token source (.css custom properties or .json); its own literals are exempt and vars are registered.
  --layers <n>      Cross-file threshold for override layers (default 3, min 2).
  --fail-on-raw     Exit 1 if any raw color / font size / radius or undefined var(--…) is found.
  --json            Print JSON instead of Markdown.
  --help, -h        Show this help (always use --help instead of reading source).

Exit codes: 0 ok | 1 --fail-on-raw and raw/undefined values found | 2 usage/input error.`;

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

function stripSvgBlocks(html) {
  let out = "";
  let i = 0;
  let depth = 0;
  const re = /<\/?svg(?=\s|>|\/)/gi;
  while (i < html.length) {
    re.lastIndex = i;
    const m = re.exec(html);
    if (!m) {
      if (depth === 0) out += html.slice(i);
      break;
    }
    if (depth === 0) out += html.slice(i, m.index);
    const isClose = m[0][1] === "/";
    // find end of this tag respecting quotes
    let j = m.index + m[0].length;
    let q = "";
    while (j < html.length) {
      const ch = html[j];
      if (q) {
        if (ch === q) q = "";
      } else if (ch === '"' || ch === "'") {
        q = ch;
      } else if (ch === ">") {
        break;
      }
      j++;
    }
    const selfClosing = !isClose && html[j - 1] === "/";
    if (isClose) depth = Math.max(0, depth - 1);
    else if (!selfClosing) depth++;
    i = j + 1;
  }
  return out;
}

// Quote-aware HTML start-tag scanner: avoids false positives on style= inside other attributes and handles '>' inside quoted attrs.
function extractInlineStyles(html) {
  const inline = [];
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt < 0) break;
    const tagMatch = /^<([a-z][a-z0-9-]*)(?=[\s/>])/i.exec(html.slice(lt));
    if (!tagMatch) {
      i = lt + 1;
      continue;
    }
    const tag = tagMatch[1].toLowerCase();
    let j = lt + tagMatch[0].length;
    while (j < html.length) {
      while (j < html.length && /\s/.test(html[j])) j++;
      if (j >= html.length || html[j] === ">") {
        j++;
        break;
      }
      if (html[j] === "/" && html[j + 1] === ">") {
        j += 2;
        break;
      }
      const nameStart = j;
      while (j < html.length && !/[\s=/>]/.test(html[j])) j++;
      const attrName = html.slice(nameStart, j).toLowerCase();
      while (j < html.length && /\s/.test(html[j])) j++;
      let val = "";
      if (html[j] === "=") {
        j++;
        while (j < html.length && /\s/.test(html[j])) j++;
        if (html[j] === '"' || html[j] === "'") {
          const q = html[j++];
          const valStart = j;
          while (j < html.length && html[j] !== q) j++;
          val = html.slice(valStart, j);
          if (html[j] === q) j++;
        } else {
          const valStart = j;
          while (j < html.length && !/[\s>]/.test(html[j])) j++;
          val = html.slice(valStart, j);
        }
      }
      if (attrName === "style" && val.trim()) {
        inline.push({ tag, body: val.replace(/\/\*[\s\S]*?\*\//g, "").trim() });
      }
    }
    i = j;
  }
  return inline;
}

function cssOf(file) {
  const src = fs.readFileSync(file, "utf8");
  if (/\.css$/i.test(file)) return { css: src, inline: [] };
  const css = [...src.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
  const cleanHtml = stripSvgBlocks(
    src
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ""),
  );
  return { css, inline: extractInlineStyles(cleanHtml) };
}

function tokensFromJson(obj, prefix = [], out = new Set()) {
  if (!obj || typeof obj !== "object") return out;
  for (const [k, v] of Object.entries(obj)) {
    if (k.startsWith("$")) continue;
    if (k.startsWith("--")) out.add(k);
    const next = [...prefix, k.replace(/^--/, "")];
    if (v && typeof v === "object" && !Array.isArray(v) && !("$value" in v) && !("value" in v)) {
      tokensFromJson(v, next, out);
    } else {
      out.add(`--${next.join("-")}`);
    }
  }
  return out;
}

// Quote- and paren-aware CSS declaration splitter (preserves semicolons inside url("data:image/svg+xml;utf8,...") and quoted strings).
function splitDecls(body) {
  const out = [];
  let start = 0;
  let depth = 0;
  let q = "";
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (q) {
      if (ch === "\\") i++;
      else if (ch === q) q = "";
    } else if (ch === '"' || ch === "'") {
      q = ch;
    } else if (ch === "(") {
      depth++;
    } else if (ch === ")" && depth > 0) {
      depth--;
    } else if (ch === ";" && depth === 0) {
      const s = body.slice(start, i).trim();
      if (s) out.push(s);
      start = i + 1;
    }
  }
  const tail = body.slice(start).trim();
  if (tail) out.push(tail);
  return out;
}

function collectDeclaredVarsFromFile(file) {
  const vars = new Set();
  if (/\.json$/i.test(file)) {
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch (e) {
      throw new Error(`Invalid JSON in token file ${file}: ${e.message}`);
    }
    tokensFromJson(parsed, [], vars);
    return vars;
  }
  const { css, inline } = cssOf(file);
  for (const entry of rules(css)) {
    if (entry.atProperty) {
      vars.add(entry.atProperty);
      continue;
    }
    for (const decl of splitDecls(entry.body)) {
      const c = decl.indexOf(":");
      if (c < 0) continue;
      const prop = decl.slice(0, c).trim();
      if (prop.startsWith("--")) vars.add(prop);
    }
  }
  for (const { body } of inline) {
    for (const decl of splitDecls(body)) {
      const c = decl.indexOf(":");
      if (c < 0) continue;
      const prop = decl.slice(0, c).trim();
      if (prop.startsWith("--")) vars.add(prop);
    }
  }
  return vars;
}

// Balanced var(--name[, fallback]) parser: unguarded refs must exist; guarded hooks only validate fallback's unguarded refs.
function extractUnguardedVars(value, out = []) {
  let i = 0;
  let q = "";
  while (i < value.length) {
    const ch = value[i];
    if (q) {
      if (ch === "\\") i += 2;
      else {
        if (ch === q) q = "";
        i++;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      q = ch;
      i++;
      continue;
    }
    const m = /^var\s*\(/i.exec(value.slice(i));
    if (m && (i === 0 || !/[\w-]/.test(value[i - 1]))) {
      const start = i + m[0].length;
      let depth = 1;
      let comma = -1;
      let j = start;
      let iq = "";
      while (j < value.length && depth > 0) {
        const c2 = value[j];
        if (iq) {
          if (c2 === "\\") j += 2;
          else {
            if (c2 === iq) iq = "";
            j++;
          }
          continue;
        }
        if (c2 === '"' || c2 === "'") iq = c2;
        else if (c2 === "(") depth++;
        else if (c2 === ")") depth--;
        else if (c2 === "," && depth === 1 && comma < 0) comma = j;
        j++;
      }
      if (depth !== 0) break;
      const innerEnd = j - 1;
      if (comma < 0) {
        const name = value.slice(start, innerEnd).trim();
        if (/^--[\w-]+$/.test(name)) out.push(name);
      } else {
        const fallback = value.slice(comma + 1, innerEnd).trim();
        extractUnguardedVars(fallback, out);
      }
      i = j;
    } else {
      i++;
    }
  }
  return out;
}

function combineNestedSelector(parentSel, childSel) {
  if (!parentSel) return childSel;
  const p = parentSel.split(",")[0].trim();
  return childSel
    .split(",")
    .map((s) => {
      const t = s.trim();
      return t.includes("&") ? t.replace(/&/g, p) : `${p} ${t}`;
    })
    .join(", ");
}

// Quote-aware CSS walker: yields { selector, body } and { atProperty }, descending into @media/@supports/@layer/@container/@scope and native CSS nesting.
function* rules(css) {
  const s = css.replace(/\/\*[\s\S]*?\*\//g, "");
  function findCloseBrace(openIdx, end) {
    let depth = 1;
    let j = openIdx;
    let q = "";
    while (j < end && depth > 0) {
      const ch = s[j];
      if (q) {
        if (ch === "\\") j += 2;
        else {
          if (ch === q) q = "";
          j++;
        }
        continue;
      }
      if (ch === '"' || ch === "'") q = ch;
      else if (ch === "{") depth++;
      else if (ch === "}") depth--;
      j++;
    }
    return j; // index right after matching '}'
  }

  function* walkStyleBody(selector, startIdx, endIdx) {
    let own = "";
    let segStart = startIdx;
    let j = startIdx;
    let q = "";
    let pDepth = 0;
    const nested = [];
    while (j < endIdx) {
      const ch = s[j];
      if (q) {
        if (ch === "\\") j += 2;
        else {
          if (ch === q) q = "";
          j++;
        }
        continue;
      }
      if (ch === '"' || ch === "'") {
        q = ch;
        j++;
      } else if (ch === "(") {
        pDepth++;
        j++;
      } else if (ch === ")" && pDepth > 0) {
        pDepth--;
        j++;
      } else if (ch === ";" && pDepth === 0) {
        own += s.slice(segStart, j + 1);
        segStart = ++j;
      } else if (ch === "{" && pDepth === 0) {
        const prelude = s.slice(segStart, j).trim();
        const closeAfter = findCloseBrace(j + 1, endIdx);
        nested.push({ prelude, open: j + 1, close: closeAfter - 1 });
        segStart = j = closeAfter;
      } else {
        j++;
      }
    }
    own += s.slice(segStart, endIdx);
    yield { selector, body: own };
    for (const n of nested) {
      if (/^@(media|supports|layer|container|document|scope)\b/i.test(n.prelude)) {
        yield* walkStyleBody(selector, n.open, n.close);
      } else if (/^@property\s+(--[\w-]+)/i.test(n.prelude)) {
        yield { atProperty: n.prelude.match(/^@property\s+(--[\w-]+)/i)[1] };
      } else if (!n.prelude.startsWith("@")) {
        yield* walkStyleBody(combineNestedSelector(selector, n.prelude), n.open, n.close);
      }
    }
  }

  function* block(startIdx, end) {
    let i = startIdx;
    let start = startIdx;
    let q = "";
    while (i < end) {
      const ch = s[i];
      if (q) {
        if (ch === "\\") i += 2;
        else {
          if (ch === q) q = "";
          i++;
        }
        continue;
      }
      if (ch === '"' || ch === "'") {
        q = ch;
        i++;
      } else if (ch === "{") {
        const prelude = s.slice(start, i).trim();
        const closeAfter = findCloseBrace(i + 1, end);
        const open = i + 1;
        const close = closeAfter - 1;
        if (/^@(media|supports|layer|container|document|scope)\b/i.test(prelude)) {
          yield* block(open, close);
        } else if (/^@property\s+(--[\w-]+)/i.test(prelude)) {
          yield { atProperty: prelude.match(/^@property\s+(--[\w-]+)/i)[1] };
        } else if (!prelude.startsWith("@")) {
          yield* walkStyleBody(prelude, open, close);
        }
        start = i = closeAfter;
      } else if (ch === ";" && s.slice(start, i).trim().startsWith("@")) {
        start = ++i;
      } else {
        i++;
      }
    }
  }
  yield* block(0, s.length);
}

const COLOR_RE = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|oklch|oklab|lab|lch|color)\(/gi;
function stripVars(val) {
  let out = "";
  let i = 0;
  let q = "";
  while (i < val.length) {
    const ch = val[i];
    if (q) {
      out += ch;
      if (ch === "\\" && i + 1 < val.length) out += val[++i];
      else if (ch === q) q = "";
      i++;
      continue;
    }
    const rest = val.slice(i);
    const fn = /^(var|url)\s*\(/i.exec(rest);
    if (fn && (i === 0 || !/[\w-]/.test(val[i - 1]))) {
      let d = 1;
      let iq = "";
      i += fn[0].length;
      while (i < val.length && d > 0) {
        const c2 = val[i];
        if (iq) {
          if (c2 === "\\") i += 2;
          else {
            if (c2 === iq) iq = "";
            i++;
          }
          continue;
        }
        if (c2 === '"' || c2 === "'") iq = c2;
        else if (c2 === "(") d++;
        else if (c2 === ")") d--;
        i++;
      }
    } else {
      if (ch === '"' || ch === "'") q = ch;
      out += val[i++];
    }
  }
  return out;
}

function lintFile(file, isTokens) {
  const r = { file, isTokens, colors: 0, fontSizes: 0, radii: 0, undefinedVars: 0, important: 0, samples: [], selectors: new Set(), declaredVars: new Set(), usedVars: [] };
  const { css, inline } = cssOf(file);
  const scanBody = (label, body) => {
    for (const decl of splitDecls(body)) {
      const c = decl.indexOf(":");
      if (c < 0) continue;
      const prop = decl.slice(0, c).trim().toLowerCase();
      const rawProp = decl.slice(0, c).trim();
      const value = decl.slice(c + 1).trim();
      if (/!important/i.test(value)) r.important++;
      if (rawProp.startsWith("--")) {
        r.declaredVars.add(rawProp);
        for (const v of extractUnguardedVars(value)) r.usedVars.push({ name: v, label, prop: rawProp });
        continue;
      }
      if (isTokens) continue;
      for (const v of extractUnguardedVars(value)) r.usedVars.push({ name: v, label, prop });
      const noVar = stripVars(value);
      const nColors = (noVar.match(COLOR_RE) || []).length;
      if (nColors) {
        r.colors += nColors;
        if (r.samples.length < 6) r.samples.push(`${label} { ${prop}: ${value.slice(0, 60)} }`);
      }
      if ((prop === "font-size" || prop === "font") && /\b\d*\.?\d+(px|rem|em)\b/.test(noVar)) {
        r.fontSizes++;
        if (r.samples.length < 6) r.samples.push(`${label} { ${prop}: ${value.slice(0, 60)} }`);
      }
      if (/^border(-(?:top|bottom)-(?:left|right)|-(?:start|end)-(?:start|end))?-radius$/.test(prop)) {
        const px = [...noVar.matchAll(/(\d*\.?\d+)px\b/g)].map((m) => Number(m[1]));
        const rel = [...noVar.matchAll(/(\d*\.?\d+)(?:rem|em)\b/g)].map((m) => Number(m[1]));
        if (px.some((v) => v > 0 && v < 999) || rel.some((v) => v > 0 && v < 99)) {
          r.radii++;
          if (r.samples.length < 6) r.samples.push(`${label} { ${prop}: ${value.slice(0, 60)} }`);
        }
      }
    }
  };
  for (const entry of rules(css)) {
    if (entry.atProperty) {
      r.declaredVars.add(entry.atProperty);
      continue;
    }
    const { selector, body } = entry;
    for (const sel of selector.split(",").map((x) => x.trim().replace(/\s+/g, " ")).filter(Boolean)) {
      if (!/^(:root|html|body|\*)$/.test(sel) && !/^\[data-(theme|mode)/.test(sel)) r.selectors.add(sel);
    }
    scanBody(sel1(selector), body);
  }
  for (const { tag, body } of inline) scanBody(`<${tag} style>`, body);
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
  const declaredVars = new Set();
  if (tokAbs) {
    try {
      for (const v of collectDeclaredVarsFromFile(tokAbs)) declaredVars.add(v);
    } catch (e) {
      console.error(String(e.message));
      process.exit(2);
    }
  }
  const results = [...new Set(files)].map((f) => lintFile(f, f === tokAbs || (!tokAbs && /token/i.test(path.basename(f)))));
  for (const r of results) for (const v of r.declaredVars) declaredVars.add(v);
  const checkUndef = Boolean(tokAbs) || results.some((r) => r.isTokens);
  if (checkUndef) {
    for (const r of results) {
      const seenUndef = new Set();
      for (const u of r.usedVars) {
        if (!declaredVars.has(u.name)) {
          r.undefinedVars++;
          if (!seenUndef.has(u.name) && r.samples.length < 8) {
            seenUndef.add(u.name);
            r.samples.push(`${u.label} { ${u.prop}: var(${u.name}) /* undefined */ }`);
          }
        }
      }
    }
  }
  const owners = new Map();
  for (const r of results) for (const s of r.selectors) (owners.get(s) || owners.set(s, []).get(s)).push(path.basename(r.file));
  const layers = [...owners].filter(([, fs2]) => fs2.length >= a.layers).sort((x, y) => y[1].length - x[1].length);
  const patchNamed = results.map((r) => path.basename(r.file)).filter((n) => PATCH_NAME.test(n.replace(/\.(css|html?)$/i, "")));
  const total = results.reduce(
    (t, r) => ({
      colors: t.colors + r.colors,
      fontSizes: t.fontSizes + r.fontSizes,
      radii: t.radii + r.radii,
      undefinedVars: t.undefinedVars + r.undefinedVars,
      important: t.important + r.important,
    }),
    { colors: 0, fontSizes: 0, radii: 0, undefinedVars: 0, important: 0 },
  );
  const rawTotal = total.colors + total.fontSizes + total.radii + total.undefinedVars;

  if (a.json) {
    console.log(
      JSON.stringify(
        {
          tool: "token-lint",
          files: results.map(({ selectors, declaredVars: _dv, usedVars: _uv, isTokens: _it, ...r }) => ({ ...r, selectors: selectors.size })),
          total,
          overrideLayers: layers.map(([s, f]) => ({ selector: s, files: f })),
          patchNamed,
        },
        null,
        2,
      ),
    );
  } else {
    const L = [
      `# Token lint`,
      ``,
      `${results.length} file(s) · raw colors ${total.colors} · raw font sizes ${total.fontSizes} · raw radii ${total.radii} · undefined vars ${total.undefinedVars} · !important ${total.important}`,
      ``,
      `| file | colors | font sizes | radii | undef vars | !important |`,
      `|---|---|---|---|---|---|`,
    ];
    for (const r of results
      .filter((x) => x.colors + x.fontSizes + x.radii + x.undefinedVars + x.important)
      .sort((x, y) => y.colors + y.fontSizes + y.radii + y.undefinedVars - (x.colors + x.fontSizes + x.radii + x.undefinedVars))
      .slice(0, 40)) {
      L.push(`| ${path.basename(r.file)} | ${r.colors} | ${r.fontSizes} | ${r.radii} | ${r.undefinedVars} | ${r.important} |`);
    }
    const samples = results.flatMap((r) => r.samples.map((s) => `${path.basename(r.file)}: ${s}`)).slice(0, 12);
    if (samples.length) L.push(``, `Samples:`, ...samples.map((s) => `- \`${s.replace(/`/g, "'")}\``));
    L.push(``, `## Override layers (selector declared in ≥${a.layers} files): ${layers.length}`);
    for (const [s, f] of layers.slice(0, 25)) L.push(`- \`${s.replace(/`/g, "'")}\` × ${f.length}: ${[...new Set(f)].join(", ")}`);
    if (patchNamed.length) L.push(``, `## Patch-named files: ${patchNamed.length}`, patchNamed.map((n) => `\`${n}\``).join(", "));
    L.push(``, `Fix order: add the missing token → reference it (fix undefined var typos); fold override layers into the component's owner file; delete emptied patch files.`);
    console.log(L.join("\n"));
  }
  if (a.failOnRaw && rawTotal > 0) process.exit(1);
}

main();

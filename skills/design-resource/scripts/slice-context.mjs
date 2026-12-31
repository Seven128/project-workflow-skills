#!/usr/bin/env node
// Deterministic, zero-dependency section slicer for design-resource.
// Extracts exact verbatim H2/H3 sections from references/*.md according to scripts/slice-map.json,
// eliminating cross-category context noise without altering or lossily summarizing core knowledge docs.
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REF_DIR = path.resolve(__dirname, "..", "references");
const DEFAULT_MAP_PATH = path.join(__dirname, "slice-map.json");
const COLD_CATALOG_SKIP = new Set([
  "sources.md",
  "reference-routing.md",
  "adoption.md",
  "project-setup.md",
  "execution-flow.md",
  "verification.md",
]);

function stripComments(text) {
  return text.replace(/<!--[\s\S]*?-->/gu, "");
}

function countNonWs(text) {
  return [...stripComments(text).replace(/\s+/gu, "")].length;
}

function parseSections(markdown) {
  const lines = markdown.split(/\r?\n/u);
  const headings = [];
  let inFence = false;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^\s*(```|~~~)/u.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = /^(#{2,3})\s+(.+?)\s*$/u.exec(line);
    if (match) {
      headings.push({
        level: match[1].length,
        raw: `${match[1]} ${match[2]}`,
        lineIdx: i,
      });
    }
  }
  const blocks = new Map();
  for (let i = 0; i < headings.length; i += 1) {
    const cur = headings[i];
    let endIdx = lines.length;
    for (let j = i + 1; j < headings.length; j += 1) {
      if (headings[j].level <= cur.level) {
        endIdx = headings[j].lineIdx;
        break;
      }
    }
    const content = lines.slice(cur.lineIdx, endIdx).join("\n").trim();
    blocks.set(cur.raw, {
      heading: cur.raw,
      level: cur.level,
      content,
      chars: countNonWs(content),
    });
  }
  return { headings, blocks, totalChars: countNonWs(markdown) };
}

function printHelp(map) {
  const stages = Object.keys(map.stages).join("|");
  const devices = Object.keys(map.dimensions.device).join("|");
  const polarities = Object.keys(map.dimensions.polarity).join("|");
  const features = Object.keys(map.dimensions.features).join(",");
  console.log(`design-resource section context slicer (zero-dependency)

Usage:
  node scripts/slice-context.mjs --stage <${stages}> [options]
  node scripts/slice-context.mjs --validate
  node scripts/slice-context.mjs --list

Options:
  --stage <name>       Target execution stage or consultation lane (${stages})
  --device <type>      Device layout dimension (${devices}) — for build / consult-visual
  --polarity <mode>    Light/dark neutral baseline (${polarities}) — for build / consult-visual
  --features <a,b>     Comma-separated feature slices (recommend 2-3; available: ${features})
  --out <path>         Write assembled slice markdown to file and print JSON summary to stdout
  --json               Print slice manifest & char metrics as JSON (no full markdown to stdout)
  --validate           Verify every (file, heading) entry in slice-map.json exists and is non-empty
  --list               List all available stages, dimensions, and budgets
  --ref-dir <dir>      Override references/ directory (default: ../references)
  --map <path>         Override slice-map.json path (default: ./slice-map.json)
  -h, --help           Show this help

Examples:
  node scripts/slice-context.mjs --stage frame --out .slice-frame.md
  node scripts/slice-context.mjs --stage build --device mobile --polarity light --features svg-micro,state-feedback --out .slice-build.md
  node scripts/slice-context.mjs --stage critique --out .slice-critique.md
  node scripts/slice-context.mjs --validate`);
}

function parseArgs(argv) {
  const opts = {
    refDir: DEFAULT_REF_DIR,
    mapPath: DEFAULT_MAP_PATH,
    stage: null,
    device: null,
    polarity: null,
    features: [],
    out: null,
    json: false,
    validate: false,
    list: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--validate") opts.validate = true;
    else if (arg === "--list") opts.list = true;
    else if (arg === "--json") opts.json = true;
    else if (arg === "--ref-dir") opts.refDir = requireValue(argv, ++i, arg);
    else if (arg === "--map") opts.mapPath = requireValue(argv, ++i, arg);
    else if (arg === "--stage") opts.stage = requireValue(argv, ++i, arg);
    else if (arg === "--device") opts.device = requireValue(argv, ++i, arg);
    else if (arg === "--polarity") opts.polarity = requireValue(argv, ++i, arg);
    else if (arg === "--features") {
      const val = requireValue(argv, ++i, arg);
      opts.features.push(...val.split(",").map((s) => s.trim()).filter(Boolean));
    } else if (arg === "--out") opts.out = requireValue(argv, ++i, arg);
    else {
      const err = new Error(`Unknown argument: ${arg}`);
      err.exitCode = 2;
      throw err;
    }
  }
  return opts;
}

function requireValue(argv, idx, flag) {
  if (idx >= argv.length || !argv[idx]) {
    const err = new Error(`Missing value for ${flag}`);
    err.exitCode = 2;
    throw err;
  }
  return argv[idx];
}

async function loadRefCache(refDir) {
  const entries = (await readdir(refDir)).filter((f) => f.endsWith(".md")).sort();
  const cache = new Map();
  let hotTotalChars = 0;
  for (const file of entries) {
    const raw = await readFile(path.join(refDir, file), "utf8");
    const parsed = parseSections(raw);
    cache.set(file, parsed);
    if (file !== "sources.md" && file !== "reference-routing.md" && file !== "execution-flow.md") {
      hotTotalChars += parsed.totalChars;
    }
  }
  return { cache, hotTotalChars };
}

function collectAllMapRefs(map) {
  const refs = [];
  for (const [stageName, cfg] of Object.entries(map.stages)) {
    for (const s of cfg.sections ?? cfg.base ?? []) {
      refs.push({ where: `stages.${stageName}`, ...s });
    }
  }
  for (const [dim, groups] of Object.entries(map.dimensions)) {
    for (const [val, items] of Object.entries(groups)) {
      for (const s of items) {
        refs.push({ where: `dimensions.${dim}.${val}`, ...s });
      }
    }
  }
  return refs;
}

function validateMap(map, cache) {
  const errors = [];
  const allRefs = collectAllMapRefs(map);
  for (const ref of allRefs) {
    const parsed = cache.get(ref.file);
    if (!parsed) {
      errors.push(`[${ref.where}] Missing reference file: ${ref.file}`);
      continue;
    }
    const sec = parsed.blocks.get(ref.heading);
    if (!sec) {
      errors.push(`[${ref.where}] Missing heading in ${ref.file}: ${ref.heading}`);
    } else if (sec.chars === 0) {
      errors.push(`[${ref.where}] Empty section in ${ref.file}: ${ref.heading}`);
    }
  }
  // Detect duplicate refs inside the same bucket
  const checkDupes = (label, list) => {
    const seen = new Set();
    for (const s of list) {
      const key = `${s.file}::${s.heading}`;
      if (seen.has(key)) errors.push(`[${label}] Duplicate section entry: ${key}`);
      seen.add(key);
    }
  };
  for (const [k, v] of Object.entries(map.stages)) {
    checkDupes(`stages.${k}`, v.sections ?? v.base ?? []);
  }
  for (const [dim, groups] of Object.entries(map.dimensions)) {
    for (const [val, items] of Object.entries(groups)) {
      checkDupes(`dimensions.${dim}.${val}`, items);
    }
  }
  return { ok: errors.length === 0, count: allRefs.length, errors };
}

function assembleSlice(map, cache, hotTotalChars, opts) {
  const stageCfg = map.stages[opts.stage];
  if (!stageCfg) {
    const err = new Error(`Invalid --stage "${opts.stage}". Expected: ${Object.keys(map.stages).join(", ")}`);
    err.exitCode = 2;
    throw err;
  }

  const selected = [];
  const seenKeys = new Set();
  const pushRef = (ref) => {
    const key = `${ref.file}::${ref.heading}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    selected.push(ref);
  };

  for (const s of stageCfg.sections ?? stageCfg.base ?? []) pushRef(s);

  const supportsDimensions = opts.stage === "build" || opts.stage === "consult-visual";
  if (supportsDimensions) {
    if (opts.device) {
      const items = map.dimensions.device[opts.device];
      if (!items) {
        const err = new Error(`Unknown --device "${opts.device}". Expected: ${Object.keys(map.dimensions.device).join(", ")}`);
        err.exitCode = 2;
        throw err;
      }
      items.forEach(pushRef);
    }
    if (opts.polarity) {
      const items = map.dimensions.polarity[opts.polarity];
      if (!items) {
        const err = new Error(`Unknown --polarity "${opts.polarity}". Expected: ${Object.keys(map.dimensions.polarity).join(", ")}`);
        err.exitCode = 2;
        throw err;
      }
      items.forEach(pushRef);
    }
    for (const feat of opts.features) {
      const items = map.dimensions.features[feat];
      if (!items) {
        const err = new Error(`Unknown feature "${feat}". Expected: ${Object.keys(map.dimensions.features).join(", ")}`);
        err.exitCode = 2;
        throw err;
      }
      items.forEach(pushRef);
    }
  } else if (opts.device || opts.polarity || opts.features.length > 0) {
    const err = new Error(`Stage "${opts.stage}" does not accept --device/--polarity/--features dimension flags.`);
    err.exitCode = 2;
    throw err;
  }

  const chunks = [];
  const manifest = [];
  let totalChars = 0;
  for (const ref of selected) {
    const parsed = cache.get(ref.file);
    const sec = parsed?.blocks.get(ref.heading);
    if (!sec) {
      throw new Error(`Broken slice-map reference: ${ref.file} -> ${ref.heading}`);
    }
    totalChars += sec.chars;
    manifest.push({ file: ref.file, heading: ref.heading, chars: sec.chars });
    chunks.push(`<!-- source: ${ref.file} -->\n${sec.content}`);
  }

  const unselectedCatalog = [];
  if (opts.stage === "build") {
    for (const [file, parsed] of cache.entries()) {
      if (COLD_CATALOG_SKIP.has(file)) continue;
      const missingH2 = parsed.headings
        .filter((h) => h.level === 2 && !seenKeys.has(`${file}::${h.raw}`))
        .map((h) => h.raw.replace(/^##\s+/u, ""));
      if (missingH2.length > 0) {
        unselectedCatalog.push(`- \`${file}\`: ${missingH2.join(" / ")}`);
      }
    }
  }

  const reductionPct = hotTotalChars > 0 ? Number(((1 - totalChars / hotTotalChars) * 100).toFixed(1)) : 0;
  const overBudget = typeof stageCfg.budgetChars === "number" && totalChars > stageCfg.budgetChars;
  const headerLines = [
    `# 按节知识切片包 · ${stageCfg.label}`,
    "",
    `- **切片参数**：\`stage=${opts.stage}\`${opts.device ? ` · device=${opts.device}` : ""}${opts.polarity ? ` · polarity=${opts.polarity}` : ""}${opts.features.length ? ` · features=${opts.features.join(",")}` : ""}`,
    `- **实测正文总量**：**${totalChars} 非空字**（相对全量热参考库 ${hotTotalChars} 字过滤无关噪声 **${reductionPct}%**；阶段目标上限 ${stageCfg.budgetChars} 字${overBudget ? "，已略超建议收紧 features 数量" : ""}）`,
    "- **已装载小节（原文件直摘，零改写）**：",
    ...manifest.map((m) => `  - \`${m.file}\` · ${m.heading} (${m.chars} 字)`),
    "",
    "---",
    "",
  ];

  const escapeHatch = unselectedCatalog.length
    ? [
        "",
        "---",
        "",
        "## 未装入书架目录（逃生口：仅遇罕见跨界硬需求时按需点读原文件对应 1 小节，常规任务勿展开）",
        ...unselectedCatalog,
        "",
      ].join("\n")
    : "";

  const markdown = headerLines.join("\n") + chunks.join("\n\n---\n\n") + escapeHatch;
  return {
    markdown,
    meta: {
      stage: opts.stage,
      label: stageCfg.label,
      device: opts.device,
      polarity: opts.polarity,
      features: opts.features,
      sections: manifest.length,
      nonWsChars: totalChars,
      hotTotalChars,
      reductionPct,
      budgetChars: stageCfg.budgetChars,
      overBudget,
      manifest,
    },
  };
}

async function main() {
  const argv = process.argv.slice(2);
  const opts = parseArgs(argv);
  const map = JSON.parse(await readFile(opts.mapPath, "utf8"));

  if (opts.help) {
    printHelp(map);
    process.exit(0);
  }
  if (argv.length === 0) {
    printHelp(map);
    process.exit(2);
  }
  if (opts.list) {
    console.log(
      JSON.stringify(
        {
          stages: Object.fromEntries(
            Object.entries(map.stages).map(([k, v]) => [k, { label: v.label, budgetChars: v.budgetChars }]),
          ),
          dimensions: {
            device: Object.keys(map.dimensions.device),
            polarity: Object.keys(map.dimensions.polarity),
            features: Object.keys(map.dimensions.features),
          },
        },
        null,
        2,
      ),
    );
    process.exit(0);
  }

  const { cache, hotTotalChars } = await loadRefCache(opts.refDir);

  if (opts.validate) {
    const res = validateMap(map, cache);
    if (!res.ok) {
      console.error("slice-map validation FAILED:\n" + res.errors.join("\n"));
      process.exit(1);
    }
    console.log(`slice-map validation OK (${res.count} indexed section entries verified across ${cache.size} reference files).`);
    process.exit(0);
  }

  if (!opts.stage) {
    const err = new Error("Missing required --stage (or use --validate / --list / --help).");
    err.exitCode = 2;
    throw err;
  }

  const { markdown, meta } = assembleSlice(map, cache, hotTotalChars, opts);
  if (opts.out) {
    await mkdir(path.dirname(path.resolve(opts.out)), { recursive: true });
    await writeFile(opts.out, markdown, "utf8");
    console.log(JSON.stringify({ ...meta, out: path.resolve(opts.out) }));
  } else if (opts.json) {
    console.log(JSON.stringify(meta, null, 2));
  } else {
    process.stdout.write(markdown);
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(err.exitCode ?? 1);
});

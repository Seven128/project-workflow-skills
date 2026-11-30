import { createHash } from "node:crypto";
import { mkdir, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CliError, EXIT_CODES, PLUGIN_ID, resolveHostTarget } from "./hosts.mjs";
import {
  isFileReadOnly,
  lockFileReadOnly,
  lstatOrNull,
  pruneEmptyDirectories,
  removeManagedDirectory,
  removeManagedFile,
  writeManagedFile,
} from "./readonly.mjs";

export const SKILL_MANIFEST_FILE = ".workflow-skill.json";
export const PLUGIN_MANIFEST_FILE = ".workflow-plugin.json";
export const MANIFEST_SCHEMA = 1;

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const BINARY_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".ico",
  ".woff",
  ".woff2",
  ".ttf",
  ".otf",
  ".zip",
  ".pdf",
]);

function compareUtf8(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function isBinaryFile(relativePath, buffer) {
  const ext = path.extname(relativePath).toLowerCase();
  if (BINARY_EXTENSIONS.has(ext)) return true;
  return buffer.includes(0);
}

function normalizeBufferForWrite(relativePath, buffer) {
  if (isBinaryFile(relativePath, buffer)) {
    return { binary: true, data: buffer };
  }
  const normalizedText = buffer.toString("utf8").replace(/\r\n/gu, "\n");
  return { binary: false, data: Buffer.from(normalizedText, "utf8") };
}

function hashFileBuffer(relativePath, buffer) {
  const { data } = normalizeBufferForWrite(relativePath, buffer);
  return createHash("sha256").update(data).digest("hex");
}

function parseFrontmatter(markdown, fallbackName) {
  const normalized = markdown.replace(/^\uFEFF/u, "").replace(/\r\n/gu, "\n");
  const match = /^---\n([\s\S]*?)\n---(?:\n|$)/u.exec(normalized);
  if (!match) {
    return { name: fallbackName, description: "" };
  }
  let name = fallbackName;
  let description = "";
  const lines = match[1].split("\n");
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const nameMatch = /^name:\s*(.+?)\s*$/u.exec(line);
    if (nameMatch) {
      name = unquoteYamlScalar(nameMatch[1]);
      continue;
    }
    const descMatch = /^description:\s*(.*)$/u.exec(line);
    if (descMatch) {
      const value = descMatch[1].trim();
      if (value === ">" || value === ">-" || value === "|" || value === "|-") {
        const block = [];
        while (i + 1 < lines.length && (/^\s+/u.test(lines[i + 1]) || lines[i + 1] === "")) {
          i += 1;
          block.push(lines[i].trim());
        }
        description = block.filter(Boolean).join(" ");
      } else {
        description = unquoteYamlScalar(value);
      }
    }
  }
  return { name: name || fallbackName, description };
}

function unquoteYamlScalar(raw) {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).replace(/\\"/gu, '"');
  }
  return trimmed;
}

export async function readPackageVersion(packageRoot = PACKAGE_ROOT) {
  const parsed = JSON.parse(await readFile(path.join(packageRoot, "package.json"), "utf8"));
  return typeof parsed.version === "string" && parsed.version.trim()
    ? parsed.version.trim()
    : "0.0.0";
}

async function readPluginJsonRecord(packageRoot = PACKAGE_ROOT) {
  const pluginJsonPath = path.join(packageRoot, "plugin.json");
  const raw = await readFile(pluginJsonPath);
  const { data } = normalizeBufferForWrite("plugin.json", raw);
  return {
    relative: "plugin.json",
    data,
    bytes: data.byteLength,
    sha256: createHash("sha256").update(data).digest("hex"),
  };
}

export async function loadPackagedSkills(packageRoot = PACKAGE_ROOT) {
  const skillsRoot = path.join(packageRoot, "skills");
  const entries = await readdir(skillsRoot, { withFileTypes: true }).catch(() => []);
  const dirNames = entries
    .filter((entry) => entry.isDirectory() && !entry.isSymbolicLink())
    .map((entry) => entry.name)
    .sort(compareUtf8);

  const records = [];
  for (const dirName of dirNames) {
    const skillDir = path.join(skillsRoot, dirName);
    const skillMdPath = path.join(skillDir, "SKILL.md");
    const skillStat = await lstatOrNull(skillMdPath);
    if (!skillStat || skillStat.isSymbolicLink() || !skillStat.isFile()) {
      continue;
    }
    const rawSkillMd = await readFile(skillMdPath, "utf8");
    const { name, description } = parseFrontmatter(rawSkillMd, dirName);
    if (name !== dirName) {
      throw new CliError(
        EXIT_CODES.failure,
        `packaged_skill_name_mismatch:${dirName} (frontmatter name=${name})`,
      );
    }
    const files = await collectSourceFiles(skillDir);
    let totalBytes = 0;
    for (const file of files) {
      if (file.relative.toLowerCase() === SKILL_MANIFEST_FILE) {
        throw new CliError(
          EXIT_CODES.failure,
          `packaged_skill_reserved_manifest:${dirName}/${file.relative}`,
        );
      }
      totalBytes += file.bytes;
    }
    records.push({
      name: dirName,
      description,
      sourceDir: skillDir,
      files,
      bytes: totalBytes,
    });
  }
  return records;
}

async function collectSourceFiles(rootDir) {
  const files = [];
  async function walk(currentDir) {
    const entries = await readdir(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isSymbolicLink()) {
        throw new CliError(EXIT_CODES.failure, `source_symlink_forbidden:${fullPath}`);
      }
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile()) {
        const relative = path.relative(rootDir, fullPath).split(path.sep).join("/");
        const raw = await readFile(fullPath);
        const { binary, data } = normalizeBufferForWrite(relative, raw);
        files.push({
          relative,
          binary,
          data,
          bytes: data.byteLength,
          sha256: createHash("sha256").update(data).digest("hex"),
        });
      }
    }
  }
  await walk(rootDir);
  files.sort((a, b) => compareUtf8(a.relative, b.relative));
  return files;
}

async function listActualSkillEntries(skillDir) {
  const out = [];
  async function walk(currentDir, depth) {
    const entries = await readdir(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (depth === 0 && entry.name.toLowerCase() === SKILL_MANIFEST_FILE) {
        continue;
      }
      const fullPath = path.join(currentDir, entry.name);
      const relative = path.relative(skillDir, fullPath).split(path.sep).join("/");
      if (entry.isSymbolicLink()) {
        out.push({ relative, absolute: fullPath, isSymlink: true, isDir: false });
      } else if (entry.isDirectory()) {
        await walk(fullPath, depth + 1);
      } else if (entry.isFile()) {
        out.push({ relative, absolute: fullPath, isSymlink: false, isDir: false });
      }
    }
  }
  await walk(skillDir, 0);
  out.sort((a, b) => compareUtf8(a.relative, b.relative));
  return out;
}

async function readSkillManifest(skillDir, expectedSkillName) {
  const manifestPath = path.join(skillDir, SKILL_MANIFEST_FILE);
  const stat = await lstatOrNull(manifestPath);
  if (!stat || stat.isSymbolicLink() || !stat.isFile()) {
    return null;
  }
  try {
    const parsed = JSON.parse(await readFile(manifestPath, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    if (parsed.schema !== MANIFEST_SCHEMA) return null;
    if (parsed.managed_by !== PLUGIN_ID) return null;
    if (parsed.skill !== expectedSkillName) return null;
    if (typeof parsed.plugin_version !== "string" || !parsed.plugin_version.trim()) return null;
    if (typeof parsed.readonly !== "boolean") return null;
    if (!parsed.files || typeof parsed.files !== "object" || Array.isArray(parsed.files)) return null;
    const files = {};
    for (const [key, value] of Object.entries(parsed.files)) {
      if (
        !key ||
        key.toLowerCase() === SKILL_MANIFEST_FILE ||
        typeof value !== "string" ||
        !/^[a-f0-9]{64}$/u.test(value)
      ) {
        return null;
      }
      files[key] = value;
    }
    if (!Object.prototype.hasOwnProperty.call(files, "SKILL.md")) return null;
    return {
      schema: MANIFEST_SCHEMA,
      managed_by: PLUGIN_ID,
      plugin_version: parsed.plugin_version.trim(),
      host: typeof parsed.host === "string" ? parsed.host : "custom",
      readonly: parsed.readonly,
      skill: expectedSkillName,
      files,
    };
  } catch {
    return null;
  }
}

async function readPluginManifest(pluginRoot) {
  const manifestPath = path.join(pluginRoot, PLUGIN_MANIFEST_FILE);
  const stat = await lstatOrNull(manifestPath);
  if (!stat || stat.isSymbolicLink() || !stat.isFile()) {
    return null;
  }
  try {
    const parsed = JSON.parse(await readFile(manifestPath, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    if (parsed.schema !== MANIFEST_SCHEMA) return null;
    if (parsed.managed_by !== PLUGIN_ID) return null;
    if (typeof parsed.plugin_version !== "string" || !parsed.plugin_version.trim()) return null;
    if (typeof parsed.readonly !== "boolean") return null;
    if (!Array.isArray(parsed.skills)) return null;
    if (!parsed.files || typeof parsed.files !== "object" || Array.isArray(parsed.files)) return null;
    if (typeof parsed.files["plugin.json"] !== "string" || !/^[a-f0-9]{64}$/u.test(parsed.files["plugin.json"])) {
      return null;
    }
    return {
      schema: MANIFEST_SCHEMA,
      managed_by: PLUGIN_ID,
      plugin_version: parsed.plugin_version.trim(),
      host: "agy",
      readonly: parsed.readonly,
      skills: parsed.skills.filter((item) => typeof item === "string").sort(compareUtf8),
      files: { "plugin.json": parsed.files["plugin.json"] },
    };
  } catch {
    return null;
  }
}

async function inspectSkillTarget(skillDir, expectedSkillName) {
  const stat = await lstatOrNull(skillDir);
  if (!stat) {
    return { state: "available" };
  }
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    return { state: "unmanaged", symlink: stat.isSymbolicLink() };
  }
  const manifest = await readSkillManifest(skillDir, expectedSkillName);
  if (!manifest) {
    return { state: "unmanaged" };
  }
  const actualEntries = await listActualSkillEntries(skillDir);
  const actualByRel = new Map(actualEntries.map((entry) => [entry.relative, entry]));
  const expectedRelatives = Object.keys(manifest.files).sort(compareUtf8);
  const expectedSet = new Set(expectedRelatives);

  const modified = [];
  const missing = [];
  const extra = [];
  const writableFiles = [];

  for (const entry of actualEntries) {
    if (!expectedSet.has(entry.relative)) {
      extra.push(entry.relative);
    }
  }

  for (const rel of expectedRelatives) {
    const actual = actualByRel.get(rel);
    if (!actual) {
      missing.push(rel);
      continue;
    }
    if (actual.isSymlink) {
      modified.push(rel);
      continue;
    }
    const raw = await readFile(actual.absolute);
    if (hashFileBuffer(rel, raw) !== manifest.files[rel]) {
      modified.push(rel);
    }
    if (manifest.readonly && !(await isFileReadOnly(actual.absolute))) {
      writableFiles.push(rel);
    }
  }

  if (manifest.readonly) {
    const manifestPath = path.join(skillDir, SKILL_MANIFEST_FILE);
    if (!(await isFileReadOnly(manifestPath))) {
      writableFiles.push(SKILL_MANIFEST_FILE);
    }
  }

  modified.sort(compareUtf8);
  missing.sort(compareUtf8);
  extra.sort(compareUtf8);
  writableFiles.sort(compareUtf8);

  const hasDrift = modified.length > 0 || missing.length > 0 || extra.length > 0;
  return {
    state: hasDrift ? "managed-modified" : "managed",
    installed_version: manifest.plugin_version,
    readonly: manifest.readonly,
    writable_files: writableFiles,
    drift: hasDrift ? { modified, missing, extra } : undefined,
  };
}

async function inspectAgyPluginRoot(pluginRoot, knownSkillNames) {
  const stat = await lstatOrNull(pluginRoot);
  if (!stat) {
    return { state: "available" };
  }
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    return { state: "unmanaged", symlink: stat.isSymbolicLink() };
  }
  const manifest = await readPluginManifest(pluginRoot);
  if (!manifest) {
    return { state: "unmanaged" };
  }
  const modified = [];
  const missing = [];
  const extra = [];
  const writableFiles = [];

  const pluginJsonPath = path.join(pluginRoot, "plugin.json");
  const pluginJsonStat = await lstatOrNull(pluginJsonPath);
  if (!pluginJsonStat) {
    missing.push("plugin.json");
  } else if (pluginJsonStat.isSymbolicLink() || !pluginJsonStat.isFile()) {
    modified.push("plugin.json");
  } else {
    const raw = await readFile(pluginJsonPath);
    if (hashFileBuffer("plugin.json", raw) !== manifest.files["plugin.json"]) {
      modified.push("plugin.json");
    }
    if (manifest.readonly && !(await isFileReadOnly(pluginJsonPath))) {
      writableFiles.push("plugin.json");
    }
  }

  if (manifest.readonly) {
    const manifestPath = path.join(pluginRoot, PLUGIN_MANIFEST_FILE);
    if (!(await isFileReadOnly(manifestPath))) {
      writableFiles.push(PLUGIN_MANIFEST_FILE);
    }
  }

  const rootEntries = await readdir(pluginRoot, { withFileTypes: true });
  for (const entry of rootEntries) {
    const lower = entry.name.toLowerCase();
    if (lower !== "plugin.json" && lower !== PLUGIN_MANIFEST_FILE && lower !== "skills") {
      extra.push(entry.name);
    }
  }

  const skillsDir = path.join(pluginRoot, "skills");
  const skillsStat = await lstatOrNull(skillsDir);
  if (skillsStat) {
    if (skillsStat.isSymbolicLink() || !skillsStat.isDirectory()) {
      modified.push("skills");
    } else {
      const skillEntries = await readdir(skillsDir, { withFileTypes: true });
      for (const entry of skillEntries) {
        if (!knownSkillNames.has(entry.name)) {
          extra.push(`skills/${entry.name}`);
        }
      }
    }
  }

  modified.sort(compareUtf8);
  missing.sort(compareUtf8);
  extra.sort(compareUtf8);
  writableFiles.sort(compareUtf8);

  const hasDrift = modified.length > 0 || missing.length > 0 || extra.length > 0;
  return {
    state: hasDrift ? "managed-modified" : "managed",
    installed_version: manifest.plugin_version,
    readonly: manifest.readonly,
    writable_files: writableFiles,
    drift: hasDrift ? { modified, missing, extra } : undefined,
  };
}

async function assertNoSymlinkPath(targetPath) {
  const resolved = path.resolve(targetPath);
  const root = path.parse(resolved).root;
  const segments = resolved.slice(root.length).split(path.sep).filter(Boolean);
  let current = root;
  for (const segment of segments) {
    current = path.join(current, segment);
    const stat = await lstatOrNull(current);
    if (!stat) break;
    if (stat.isSymbolicLink()) {
      throw new CliError(EXIT_CODES.failure, `symlink_target_forbidden:${current}`);
    }
  }
}

function renderSkillManifest(skill, { version, host, readonly }) {
  const files = {};
  for (const file of skill.files) {
    files[file.relative] = file.sha256;
  }
  const payload = {
    schema: MANIFEST_SCHEMA,
    managed_by: PLUGIN_ID,
    plugin_version: version,
    host,
    readonly,
    skill: skill.name,
    files,
  };
  return Buffer.from(`${JSON.stringify(payload, null, 2)}\n`, "utf8");
}

function renderPluginManifest(pluginJsonRecord, { version, readonly, installedSkills }) {
  const payload = {
    schema: MANIFEST_SCHEMA,
    managed_by: PLUGIN_ID,
    plugin_version: version,
    host: "agy",
    readonly,
    skills: [...installedSkills].sort(compareUtf8),
    files: {
      "plugin.json": pluginJsonRecord.sha256,
    },
  };
  return Buffer.from(`${JSON.stringify(payload, null, 2)}\n`, "utf8");
}

async function computeSkillChanges(skillDir, skill) {
  const stat = await lstatOrNull(skillDir);
  if (!stat) {
    return {
      added: skill.files.map((item) => item.relative),
      updated: [],
      unchanged: [],
      removed: [],
    };
  }
  const added = [];
  const updated = [];
  const unchanged = [];
  const expectedSet = new Set(skill.files.map((item) => item.relative));

  for (const file of skill.files) {
    const destPath = path.join(skillDir, ...file.relative.split("/"));
    const destStat = await lstatOrNull(destPath);
    if (!destStat) {
      added.push(file.relative);
      continue;
    }
    if (destStat.isSymbolicLink() || !destStat.isFile()) {
      updated.push(file.relative);
      continue;
    }
    const existingRaw = await readFile(destPath);
    if (hashFileBuffer(file.relative, existingRaw) === file.sha256) {
      unchanged.push(file.relative);
    } else {
      updated.push(file.relative);
    }
  }

  const actualEntries = await listActualSkillEntries(skillDir);
  const removed = actualEntries
    .map((entry) => entry.relative)
    .filter((rel) => !expectedSet.has(rel));

  return {
    added: added.sort(compareUtf8),
    updated: updated.sort(compareUtf8),
    unchanged: unchanged.sort(compareUtf8),
    removed: removed.sort(compareUtf8),
  };
}

function resolveSelectedSkills(names, all, sources, { requireSelection }) {
  if (all && names && names.length > 0) {
    throw new CliError(
      EXIT_CODES.arguments,
      "Specify either explicit skill names or --all, not both.",
    );
  }
  if (all) return sources;
  const requested = [...new Set((names ?? []).map((item) => item.trim()).filter(Boolean))];
  if (requested.length === 0) {
    if (requireSelection) {
      throw new CliError(
        EXIT_CODES.arguments,
        `Specify one or more skill names or --all. Available: ${sources.map((s) => s.name).join(", ")}`,
      );
    }
    return sources;
  }
  const byName = new Map(sources.map((s) => [s.name, s]));
  const selected = [];
  for (const name of requested) {
    const found = byName.get(name);
    if (!found) {
      throw new CliError(
        EXIT_CODES.arguments,
        `Unknown skill "${name}". Available: ${sources.map((s) => s.name).join(", ")}`,
      );
    }
    selected.push(found);
  }
  return selected;
}

export function formatDriftInline(drift) {
  const parts = [];
  if (drift.modified.length > 0) parts.push(`modified: ${drift.modified.join(", ")}`);
  if (drift.missing.length > 0) parts.push(`missing: ${drift.missing.join(", ")}`);
  if (drift.extra.length > 0) parts.push(`extra: ${drift.extra.join(", ")}`);
  return parts.join("; ");
}

function buildRemediationHint(skillName, hostInfo) {
  const targetFlag =
    hostInfo.host === "custom"
      ? `--target "${hostInfo.skillsRoot}"`
      : `--host ${hostInfo.host}`;
  return `若为项目专属规则，请迁移至当前项目的 .agents/workflow/${skillName}.md，再执行 wf-skills update ${skillName} ${targetFlag} --reset 还原全局插件。`;
}

export async function listSkills(options = {}) {
  const packageRoot = options.packageRoot ?? PACKAGE_ROOT;
  const hostInfo = resolveHostTarget(options);
  const sources = await loadPackagedSkills(packageRoot);
  const knownNames = new Set(sources.map((s) => s.name));
  const version = await readPackageVersion(packageRoot);

  const pluginRootStatus =
    hostInfo.mode === "agy-plugin"
      ? await inspectAgyPluginRoot(hostInfo.pluginRoot, knownNames)
      : null;

  const skills = [];
  for (const source of sources) {
    const skillDir = path.join(hostInfo.skillsRoot, source.name);
    const inspected = await inspectSkillTarget(skillDir, source.name);
    skills.push({
      name: source.name,
      description: source.description,
      files: source.files.map((item) => item.relative),
      bytes: source.bytes,
      state: inspected.state,
      installed: inspected.state === "managed" || inspected.state === "managed-modified",
      installed_version: inspected.installed_version,
      readonly: inspected.readonly,
      writable_files: inspected.writable_files ?? [],
      drift: inspected.drift,
      target_path: skillDir,
    });
  }

  return {
    plugin: PLUGIN_ID,
    source_version: version,
    host: hostInfo.host,
    mode: hostInfo.mode,
    plugin_root: hostInfo.pluginRoot,
    skills_root: hostInfo.skillsRoot,
    plugin_root_status: pluginRootStatus,
    skills,
  };
}

export async function statusSkills(options = {}) {
  const listing = await listSkills(options);
  const issues = [];

  if (listing.plugin_root_status) {
    const ps = listing.plugin_root_status;
    if (ps.state === "unmanaged") {
      issues.push({
        scope: "plugin-root",
        target_path: listing.plugin_root,
        code: "plugin_root_unmanaged",
        message: `AGY plugin root exists without valid ${PLUGIN_MANIFEST_FILE}: ${listing.plugin_root}`,
      });
    } else if (ps.state === "managed-modified") {
      issues.push({
        scope: "plugin-root",
        target_path: listing.plugin_root,
        code: "plugin_root_modified",
        drift: ps.drift,
        message: `AGY plugin root modified (${formatDriftInline(ps.drift)})`,
      });
    }
    if (ps.writable_files && ps.writable_files.length > 0) {
      issues.push({
        scope: "plugin-root",
        target_path: listing.plugin_root,
        code: "readonly_lock_drift",
        writable_files: ps.writable_files,
        message: `Plugin root files lost read-only lock: ${ps.writable_files.join(", ")}`,
      });
    }
  }

  for (const skill of listing.skills) {
    if (skill.state === "unmanaged") {
      issues.push({
        scope: skill.name,
        target_path: skill.target_path,
        code: "skill_unmanaged",
        message: `Unmanaged directory collides with ${skill.name}: ${skill.target_path}`,
      });
    } else if (skill.state === "managed-modified") {
      issues.push({
        scope: skill.name,
        target_path: skill.target_path,
        code: "skill_modified",
        drift: skill.drift,
        message: `${skill.name} modified (${formatDriftInline(skill.drift)}). ${buildRemediationHint(skill.name, { host: listing.host, skillsRoot: listing.skills_root })}`,
      });
    }
    if (skill.writable_files.length > 0) {
      issues.push({
        scope: skill.name,
        target_path: skill.target_path,
        code: "readonly_lock_drift",
        writable_files: skill.writable_files,
        message: `${skill.name} files lost read-only lock: ${skill.writable_files.join(", ")}`,
      });
    }
  }

  return {
    ...listing,
    ok: issues.length === 0,
    issues,
  };
}

export async function installSkills(options = {}) {
  const packageRoot = options.packageRoot ?? PACKAGE_ROOT;
  const hostInfo = resolveHostTarget(options);
  const sources = await loadPackagedSkills(packageRoot);
  const knownNames = new Set(sources.map((s) => s.name));
  const selected = resolveSelectedSkills(options.names, options.all === true, sources, {
    requireSelection: true,
  });
  const readonly = options.readonly !== undefined ? options.readonly === true : true;
  const reset = options.reset === true;
  const dryRun = options.dryRun === true;
  const version = await readPackageVersion(packageRoot);

  // Preflight symlink and destination safety (fail-closed)
  await assertNoSymlinkPath(hostInfo.pluginRoot ?? hostInfo.skillsRoot);
  await assertNoSymlinkPath(hostInfo.skillsRoot);

  if (hostInfo.mode === "agy-plugin") {
    const pluginRootState = await inspectAgyPluginRoot(hostInfo.pluginRoot, knownNames);
    if (pluginRootState.state === "unmanaged") {
      if (pluginRootState.symlink) {
        throw new CliError(
          EXIT_CODES.failure,
          `plugin_root_symlink_forbidden:${hostInfo.pluginRoot}`,
        );
      }
      if (!reset) {
        throw new CliError(
          EXIT_CODES.failure,
          `plugin_root_unmanaged:${hostInfo.pluginRoot}; directory exists without valid ${PLUGIN_MANIFEST_FILE} — review or remove it first, or pass --reset to take over.`,
        );
      }
    } else if (pluginRootState.state === "managed-modified" && !reset) {
      throw new CliError(
        EXIT_CODES.failure,
        `plugin_root_modified:${hostInfo.pluginRoot} (${formatDriftInline(pluginRootState.drift)}); pass --reset to restore upstream plugin files.`,
      );
    }
  }

  const plans = [];
  for (const skill of selected) {
    const skillDir = path.join(hostInfo.skillsRoot, skill.name);
    await assertNoSymlinkPath(skillDir);
    const stat = await lstatOrNull(skillDir);
    let previousState = "available";
    if (stat) {
      if (stat.isSymbolicLink()) {
        throw new CliError(EXIT_CODES.failure, `skill_target_symlink_forbidden:${skillDir}`);
      }
      if (!stat.isDirectory()) {
        throw new CliError(EXIT_CODES.failure, `skill_target_not_directory:${skillDir}`);
      }
      const inspected = await inspectSkillTarget(skillDir, skill.name);
      previousState = inspected.state;
      if (!reset) {
        if (inspected.state === "unmanaged") {
          throw new CliError(
            EXIT_CODES.failure,
            `skill_already_exists_unmanaged:${skillDir}; directory is not managed by ${PLUGIN_ID} — back up/remove it first or pass --reset to explicitly take over.`,
          );
        }
        if (inspected.state === "managed-modified") {
          throw new CliError(
            EXIT_CODES.failure,
            `skill_modified:${skillDir} (${formatDriftInline(inspected.drift)}). ${buildRemediationHint(skill.name, hostInfo)}`,
          );
        }
        throw new CliError(
          EXIT_CODES.failure,
          `skill_already_exists:${skillDir} (state=managed); use 'wf-skills update' to refresh or pass --reset to reinstall.`,
        );
      }
    }
    const changes = await computeSkillChanges(skillDir, skill);
    plans.push({
      skill,
      skillDir,
      previousState,
      changes,
    });
  }

  if (dryRun) {
    return {
      plugin: PLUGIN_ID,
      source_version: version,
      host: hostInfo.host,
      mode: hostInfo.mode,
      plugin_root: hostInfo.pluginRoot,
      skills_root: hostInfo.skillsRoot,
      readonly,
      reset,
      dry_run: true,
      results: plans.map((plan) => ({
        name: plan.skill.name,
        target_path: plan.skillDir,
        previous_state: plan.previousState,
        readonly,
        changes: plan.changes,
        action: "planned",
      })),
    };
  }

  const results = await applySkillWrites({
    packageRoot,
    hostInfo,
    plans,
    version,
    readonly,
    knownNames,
    actionForExisting: "reset",
  });

  return {
    plugin: PLUGIN_ID,
    source_version: version,
    host: hostInfo.host,
    mode: hostInfo.mode,
    plugin_root: hostInfo.pluginRoot,
    skills_root: hostInfo.skillsRoot,
    readonly,
    reset,
    dry_run: false,
    results,
  };
}

export async function updateSkills(options = {}) {
  const packageRoot = options.packageRoot ?? PACKAGE_ROOT;
  const hostInfo = resolveHostTarget(options);
  const sources = await loadPackagedSkills(packageRoot);
  const knownNames = new Set(sources.map((s) => s.name));
  const explicitSelection = Array.isArray(options.names) && options.names.length > 0;
  const candidates = resolveSelectedSkills(options.names, options.all === true, sources, {
    requireSelection: false,
  });
  const reset = options.reset === true;
  const dryRun = options.dryRun === true;
  const version = await readPackageVersion(packageRoot);

  await assertNoSymlinkPath(hostInfo.pluginRoot ?? hostInfo.skillsRoot);
  await assertNoSymlinkPath(hostInfo.skillsRoot);

  let pluginRootReadonly = true;
  if (hostInfo.mode === "agy-plugin") {
    const pluginRootState = await inspectAgyPluginRoot(hostInfo.pluginRoot, knownNames);
    if (pluginRootState.state === "unmanaged") {
      throw new CliError(
        EXIT_CODES.failure,
        `plugin_root_unmanaged:${hostInfo.pluginRoot}; refusing to update unmanaged directory.`,
      );
    }
    if (pluginRootState.state === "managed-modified" && !reset) {
      throw new CliError(
        EXIT_CODES.failure,
        `plugin_root_modified:${hostInfo.pluginRoot} (${formatDriftInline(pluginRootState.drift)}); pass --reset to restore upstream plugin root.`,
      );
    }
    if (typeof pluginRootState.readonly === "boolean") {
      pluginRootReadonly = pluginRootState.readonly;
    }
  }

  const plans = [];
  const skippedNotInstalled = [];
  const skippedUnmanaged = [];
  const skippedModified = [];

  for (const skill of candidates) {
    const skillDir = path.join(hostInfo.skillsRoot, skill.name);
    await assertNoSymlinkPath(skillDir);
    const stat = await lstatOrNull(skillDir);
    if (!stat) {
      if (explicitSelection) {
        throw new CliError(
          EXIT_CODES.failure,
          `skill_not_installed:${skillDir}; run 'wf-skills install ${skill.name}' first.`,
        );
      }
      skippedNotInstalled.push(skill.name);
      continue;
    }
    if (stat.isSymbolicLink()) {
      throw new CliError(EXIT_CODES.failure, `skill_target_symlink_forbidden:${skillDir}`);
    }
    if (!stat.isDirectory()) {
      throw new CliError(EXIT_CODES.failure, `skill_target_not_directory:${skillDir}`);
    }
    const inspected = await inspectSkillTarget(skillDir, skill.name);
    if (inspected.state === "unmanaged") {
      if (explicitSelection) {
        throw new CliError(
          EXIT_CODES.failure,
          `skill_unmanaged:${skillDir}; directory is not managed by ${PLUGIN_ID} — refusing to overwrite.`,
        );
      }
      skippedUnmanaged.push(skill.name);
      continue;
    }
    if (inspected.state === "managed-modified" && !reset) {
      if (explicitSelection) {
        throw new CliError(
          EXIT_CODES.failure,
          `skill_modified:${skillDir} (${formatDriftInline(inspected.drift)}). ${buildRemediationHint(skill.name, hostInfo)}`,
        );
      }
      skippedModified.push({
        name: skill.name,
        target_path: skillDir,
        drift: inspected.drift,
        hint: buildRemediationHint(skill.name, hostInfo),
      });
      continue;
    }

    const effectiveReadonly =
      options.readonly !== undefined
        ? options.readonly === true
        : inspected.readonly ?? pluginRootReadonly;

    const changes = await computeSkillChanges(skillDir, skill);
    plans.push({
      skill,
      skillDir,
      previousState: inspected.state,
      changes,
      readonly: effectiveReadonly,
    });
  }

  // Fail-closed in batch update if any managed skill was modified and --reset was not passed
  if (!explicitSelection && skippedModified.length > 0) {
    const details = skippedModified
      .map((item) => `${item.name} (${formatDriftInline(item.drift)}) — ${item.hint}`)
      .join("\n  ");
    throw new CliError(
      EXIT_CODES.failure,
      `skill_modified_batch_blocked:\n  ${details}`,
    );
  }

  if (dryRun || plans.length === 0) {
    return {
      plugin: PLUGIN_ID,
      source_version: version,
      host: hostInfo.host,
      mode: hostInfo.mode,
      plugin_root: hostInfo.pluginRoot,
      skills_root: hostInfo.skillsRoot,
      reset,
      dry_run: dryRun,
      results: plans.map((plan) => ({
        name: plan.skill.name,
        target_path: plan.skillDir,
        previous_state: plan.previousState,
        readonly: plan.readonly,
        changes: plan.changes,
        action: "planned",
      })),
      skipped_not_installed: skippedNotInstalled,
      skipped_unmanaged: skippedUnmanaged,
      skipped_modified: skippedModified,
    };
  }

  const effectiveRootReadonly =
    options.readonly !== undefined ? options.readonly === true : pluginRootReadonly;

  const results = await applySkillWrites({
    packageRoot,
    hostInfo,
    plans,
    version,
    readonly: effectiveRootReadonly,
    knownNames,
    actionForExisting: reset ? "reset" : "updated",
  });

  return {
    plugin: PLUGIN_ID,
    source_version: version,
    host: hostInfo.host,
    mode: hostInfo.mode,
    plugin_root: hostInfo.pluginRoot,
    skills_root: hostInfo.skillsRoot,
    reset,
    dry_run: false,
    results,
    skipped_not_installed: skippedNotInstalled,
    skipped_unmanaged: skippedUnmanaged,
    skipped_modified: skippedModified,
  };
}

export async function uninstallSkills(options = {}) {
  const packageRoot = options.packageRoot ?? PACKAGE_ROOT;
  const hostInfo = resolveHostTarget(options);
  const sources = await loadPackagedSkills(packageRoot);
  const knownNames = new Set(sources.map((s) => s.name));
  const selected = resolveSelectedSkills(options.names, options.all === true, sources, {
    requireSelection: true,
  });
  const reset = options.reset === true;
  const dryRun = options.dryRun === true;
  const version = await readPackageVersion(packageRoot);

  await assertNoSymlinkPath(hostInfo.pluginRoot ?? hostInfo.skillsRoot);
  await assertNoSymlinkPath(hostInfo.skillsRoot);

  const toRemove = [];
  const skippedNotInstalled = [];

  for (const skill of selected) {
    const skillDir = path.join(hostInfo.skillsRoot, skill.name);
    await assertNoSymlinkPath(skillDir);
    const stat = await lstatOrNull(skillDir);
    if (!stat) {
      skippedNotInstalled.push(skill.name);
      continue;
    }
    if (stat.isSymbolicLink()) {
      throw new CliError(EXIT_CODES.failure, `skill_target_symlink_forbidden:${skillDir}`);
    }
    if (!stat.isDirectory()) {
      throw new CliError(EXIT_CODES.failure, `skill_target_not_directory:${skillDir}`);
    }
    const inspected = await inspectSkillTarget(skillDir, skill.name);
    if (inspected.state === "unmanaged") {
      throw new CliError(
        EXIT_CODES.failure,
        `skill_unmanaged:${skillDir}; refusing to uninstall unmanaged directory.`,
      );
    }
    if (inspected.state === "managed-modified" && !reset) {
      throw new CliError(
        EXIT_CODES.failure,
        `skill_modified:${skillDir} (${formatDriftInline(inspected.drift)}); review local edits or pass --reset to force uninstall.`,
      );
    }
    toRemove.push({ skill, skillDir, previousState: inspected.state });
  }

  let removePluginRoot = false;
  let remainingManagedSkills = [];
  if (hostInfo.mode === "agy-plugin" && (await lstatOrNull(hostInfo.pluginRoot))) {
    const pluginRootState = await inspectAgyPluginRoot(hostInfo.pluginRoot, knownNames);
    if (pluginRootState.state === "unmanaged") {
      throw new CliError(
        EXIT_CODES.failure,
        `plugin_root_unmanaged:${hostInfo.pluginRoot}; refusing to modify unmanaged directory.`,
      );
    }
    if (pluginRootState.state === "managed-modified" && !reset) {
      throw new CliError(
        EXIT_CODES.failure,
        `plugin_root_modified:${hostInfo.pluginRoot} (${formatDriftInline(pluginRootState.drift)}); pass --reset to force uninstall.`,
      );
    }
    const removingSet = new Set(toRemove.map((item) => item.skill.name));
    for (const source of sources) {
      if (removingSet.has(source.name)) continue;
      const otherState = await inspectSkillTarget(
        path.join(hostInfo.skillsRoot, source.name),
        source.name,
      );
      if (otherState.state === "managed" || otherState.state === "managed-modified") {
        remainingManagedSkills.push(source.name);
      }
    }
    removePluginRoot = remainingManagedSkills.length === 0;
  }

  if (dryRun) {
    return {
      plugin: PLUGIN_ID,
      host: hostInfo.host,
      mode: hostInfo.mode,
      plugin_root: hostInfo.pluginRoot,
      skills_root: hostInfo.skillsRoot,
      dry_run: true,
      removed_plugin_root: removePluginRoot,
      results: toRemove.map((item) => ({
        name: item.skill.name,
        target_path: item.skillDir,
        previous_state: item.previousState,
        action: "planned-uninstall",
      })),
      skipped_not_installed: skippedNotInstalled,
    };
  }

  const results = [];
  for (const item of toRemove) {
    await removeManagedDirectory(item.skillDir);
    results.push({
      name: item.skill.name,
      target_path: item.skillDir,
      previous_state: item.previousState,
      action: "uninstalled",
    });
  }

  if (hostInfo.mode === "agy-plugin" && (await lstatOrNull(hostInfo.pluginRoot))) {
    if (removePluginRoot) {
      await removeManagedDirectory(hostInfo.pluginRoot);
    } else {
      const pluginJsonRecord = await readPluginJsonRecord(packageRoot);
      const existingPluginManifest = await readPluginManifest(hostInfo.pluginRoot);
      const keepReadonly = existingPluginManifest?.readonly ?? true;
      await writeManagedFile(
        path.join(hostInfo.pluginRoot, PLUGIN_MANIFEST_FILE),
        renderPluginManifest(pluginJsonRecord, {
          version,
          readonly: keepReadonly,
          installedSkills: remainingManagedSkills,
        }),
        { readonly: keepReadonly },
      );
    }
  }

  return {
    plugin: PLUGIN_ID,
    host: hostInfo.host,
    mode: hostInfo.mode,
    plugin_root: hostInfo.pluginRoot,
    skills_root: hostInfo.skillsRoot,
    dry_run: false,
    removed_plugin_root: removePluginRoot,
    results,
    skipped_not_installed: skippedNotInstalled,
  };
}

async function applySkillWrites({
  packageRoot,
  hostInfo,
  plans,
  version,
  readonly,
  knownNames,
  actionForExisting,
}) {
  await mkdir(hostInfo.skillsRoot, { recursive: true });
  const results = [];

  for (const plan of plans) {
    const skillReadonly = plan.readonly ?? readonly;
    const existed = plan.previousState !== "available";
    await mkdir(plan.skillDir, { recursive: true });

    const expectedRelatives = new Set(plan.skill.files.map((item) => item.relative));

    for (const file of plan.skill.files) {
      const destPath = path.join(plan.skillDir, ...file.relative.split("/"));
      await writeManagedFile(destPath, file.data, { readonly: skillReadonly });
    }

    if (existed) {
      const actualEntries = await listActualSkillEntries(plan.skillDir);
      for (const entry of actualEntries) {
        if (!expectedRelatives.has(entry.relative)) {
          await removeManagedFile(entry.absolute);
          await pruneEmptyDirectories(path.dirname(entry.absolute), plan.skillDir);
        }
      }
    }

    await writeManagedFile(
      path.join(plan.skillDir, SKILL_MANIFEST_FILE),
      renderSkillManifest(plan.skill, {
        version,
        host: hostInfo.host,
        readonly: skillReadonly,
      }),
      { readonly: skillReadonly },
    );

    // Ensure every managed file reflects the target readonly state even if unchanged
    if (skillReadonly) {
      for (const file of plan.skill.files) {
        await lockFileReadOnly(path.join(plan.skillDir, ...file.relative.split("/")));
      }
    }

    results.push({
      name: plan.skill.name,
      target_path: plan.skillDir,
      previous_state: plan.previousState,
      readonly: skillReadonly,
      changes: plan.changes,
      action: existed ? actionForExisting : "installed",
    });
  }

  if (hostInfo.mode === "agy-plugin") {
    const pluginJsonRecord = await readPluginJsonRecord(packageRoot);
    await writeManagedFile(
      path.join(hostInfo.pluginRoot, "plugin.json"),
      pluginJsonRecord.data,
      { readonly },
    );

    // Remove unexpected extra files at AGY plugin root and unknown entries under skills/ on explicit reset
    const rootEntries = await readdir(hostInfo.pluginRoot, { withFileTypes: true });
    for (const entry of rootEntries) {
      const lower = entry.name.toLowerCase();
      if (lower !== "plugin.json" && lower !== PLUGIN_MANIFEST_FILE && lower !== "skills") {
        await removeManagedDirectory(path.join(hostInfo.pluginRoot, entry.name));
      }
    }
    const agySkillEntries = await readdir(hostInfo.skillsRoot, { withFileTypes: true }).catch(() => []);
    for (const entry of agySkillEntries) {
      if (!knownNames.has(entry.name)) {
        await removeManagedDirectory(path.join(hostInfo.skillsRoot, entry.name));
      }
    }

    const installedSkillNames = [];
    for (const name of knownNames) {
      const inspected = await inspectSkillTarget(path.join(hostInfo.skillsRoot, name), name);
      if (inspected.state === "managed" || inspected.state === "managed-modified") {
        installedSkillNames.push(name);
      }
    }

    await writeManagedFile(
      path.join(hostInfo.pluginRoot, PLUGIN_MANIFEST_FILE),
      renderPluginManifest(pluginJsonRecord, {
        version,
        readonly,
        installedSkills: installedSkillNames,
      }),
      { readonly },
    );
  }

  return results;
}

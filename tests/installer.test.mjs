import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmod, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  PLUGIN_MANIFEST_FILE,
  SKILL_MANIFEST_FILE,
  loadPackagedSkills,
} from "../lib/installer.mjs";
import { isFileReadOnly, lstatOrNull, unlockTreeWritable } from "../lib/readonly.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CLI_PATH = path.join(REPO_ROOT, "bin", "wf-skills.mjs");

const EXPECTED_SKILLS = [
  "design-resource",
  "development-execution",
  "durable-goal",
  "handoff",
  "solution-research",
];

const ALLOWED_AGY_PLUGIN_FIELDS = new Set([
  "name",
  "displayName",
  "version",
  "description",
  "logo",
  "suggestedPrompts",
  "author",
  "homepage",
  "repository",
  "disabled",
]);

function runCli(args, envOverrides = {}) {
  const res = spawnSync(process.execPath, [CLI_PATH, ...args], {
    cwd: REPO_ROOT,
    env: { ...process.env, ...envOverrides },
    encoding: "utf8",
    windowsHide: true,
  });
  return res;
}

async function createTempDir(prefix) {
  return mkdtemp(path.join(os.tmpdir(), prefix));
}

async function cleanupTempDir(dir) {
  await unlockTreeWritable(dir).catch(() => {});
  await rm(dir, { recursive: true, force: true });
}

test("plugin.json obeys AGY allowed top-level fields and all 5 skills are self-contained", async () => {
  const pluginJson = JSON.parse(await readFile(path.join(REPO_ROOT, "plugin.json"), "utf8"));
  for (const key of Object.keys(pluginJson)) {
    assert.ok(ALLOWED_AGY_PLUGIN_FIELDS.has(key), `Unexpected plugin.json field: ${key}`);
  }
  assert.equal(pluginJson.name, "project-workflow-skills");
  assert.ok(Array.isArray(pluginJson.suggestedPrompts) && pluginJson.suggestedPrompts.length <= 3);

  const FORBIDDEN_SPECIFIC_LEAK_RE = /微信|wechat|wxss|wxml|miniprogram|<map>|starward/iu;

  const skills = await loadPackagedSkills(REPO_ROOT);
  assert.deepEqual(skills.map((s) => s.name), EXPECTED_SKILLS);
  for (const skill of skills) {
    const skillMd = skill.files.find((f) => f.relative === "SKILL.md");
    assert.ok(skillMd, `Missing SKILL.md in ${skill.name}`);
    const skillMdText = skillMd.data.toString("utf8");
    assert.match(
      skillMdText,
      new RegExp(`^---\\r?\\nname:\\s*${skill.name}\\r?\\ndescription:\\s*.+`, "u"),
      `Invalid SKILL.md frontmatter in ${skill.name}`,
    );

    for (const file of skill.files) {
      if (!file.relative.endsWith(".md")) continue;
      const text = file.data.toString("utf8");
      const leakMatch = FORBIDDEN_SPECIFIC_LEAK_RE.exec(text);
      assert.equal(
        leakMatch,
        null,
        `Project/framework-specific leak (${leakMatch?.[0]}) in ${skill.name}/${file.relative}`,
      );
      const linkRe = /\]\(([^)]+)\)/gu;
      let match;
      while ((match = linkRe.exec(text)) !== null) {
        const target = match[1].split("#")[0].trim();
        if (!target || /^https?:\/\//iu.test(target) || target.startsWith("#")) continue;
        const resolved = path.resolve(path.dirname(path.join(skill.sourceDir, file.relative)), target);
        assert.ok(
          resolved.startsWith(skill.sourceDir + path.sep),
          `Cross-skill or escaping link in ${skill.name}/${file.relative}: ${match[1]}`,
        );
        const stat = await lstatOrNull(resolved);
        assert.ok(stat && stat.isFile(), `Broken relative link in ${skill.name}/${file.relative}: ${match[1]}`);
      }
    }
  }
});

test("AGY plugin install locks managed files read-only, detects drift, fails closed, resets, and uninstalls cleanly on Windows", async (t) => {
  const sandbox = await createTempDir("wf-skills-agy-");
  t.after(async () => cleanupTempDir(sandbox));

  const env = { AGY_CONFIG_DIR: sandbox };
  const pluginRoot = path.join(sandbox, "plugins", "project-workflow-skills");

  // 1. Dry-run install leaves filesystem untouched
  const dryRun = runCli(["install", "--all", "--host", "agy", "--dry-run", "--json"], env);
  assert.equal(dryRun.status, 0, dryRun.stderr);
  const dryData = JSON.parse(dryRun.stdout);
  assert.equal(dryData.dry_run, true);
  assert.equal(dryData.results.length, 5);
  assert.equal(await lstatOrNull(pluginRoot), null);

  // 2. Real install (default readonly=true)
  const installed = runCli(["install", "--all", "--host", "agy", "--json"], env);
  assert.equal(installed.status, 0, installed.stderr);
  const installData = JSON.parse(installed.stdout);
  assert.equal(installData.readonly, true);
  assert.equal(installData.results.length, 5);

  const handoffSkillMd = path.join(pluginRoot, "skills", "handoff", "SKILL.md");
  const handoffManifest = path.join(pluginRoot, "skills", "handoff", SKILL_MANIFEST_FILE);
  const pluginJsonDest = path.join(pluginRoot, "plugin.json");
  const pluginManifestDest = path.join(pluginRoot, PLUGIN_MANIFEST_FILE);

  // Managed files are read-only; direct write attempt fails
  assert.equal(await isFileReadOnly(handoffSkillMd), true);
  assert.equal(await isFileReadOnly(handoffManifest), true);
  assert.equal(await isFileReadOnly(pluginJsonDest), true);
  assert.equal(await isFileReadOnly(pluginManifestDest), true);
  await assert.rejects(
    () => writeFile(handoffSkillMd, "accidental edit\n", "utf8"),
    (err) => err && (err.code === "EPERM" || err.code === "EACCES"),
  );

  // 3. Status reports OK
  const statusOk = runCli(["status", "--host", "agy", "--json"], env);
  assert.equal(statusOk.status, 0, statusOk.stderr);
  assert.equal(JSON.parse(statusOk.stdout).ok, true);

  // 4. Clearing read-only bit is detected by status, and clean update re-locks it
  await chmod(handoffSkillMd, 0o666);
  const statusUnlocked = runCli(["status", "--host", "agy", "--json"], env);
  assert.equal(statusUnlocked.status, 1);
  const unlockedData = JSON.parse(statusUnlocked.stdout);
  assert.equal(unlockedData.ok, false);
  assert.ok(unlockedData.issues.some((i) => i.code === "readonly_lock_drift" && i.scope === "handoff"));

  // CRLF line ending conversion without text change still matches LF-normalized hash
  const lfText = await readFile(handoffSkillMd, "utf8");
  await writeFile(handoffSkillMd, lfText.replace(/\n/gu, "\r\n"), "utf8");

  const relockUpdate = runCli(["update", "handoff", "--host", "agy", "--json"], env);
  assert.equal(relockUpdate.status, 0, relockUpdate.stderr);
  assert.equal(await isFileReadOnly(handoffSkillMd), true);
  assert.equal(runCli(["status", "--host", "agy", "--json"], env).status, 0);

  // 5. Local edit + extra file triggers fail-closed on update with .agents/workflow/<skill>.md hint
  await chmod(handoffSkillMd, 0o666);
  await writeFile(handoffSkillMd, `${lfText}\n<!-- project tweak -->\n`, "utf8");
  const extraFile = path.join(pluginRoot, "skills", "handoff", "project-notes.md");
  await writeFile(extraFile, "should belong in .agents/workflow/handoff.md\n", "utf8");

  const blockedSingle = runCli(["update", "handoff", "--host", "agy"], env);
  assert.equal(blockedSingle.status, 1);
  assert.match(blockedSingle.stderr, /skill_modified/);
  assert.match(blockedSingle.stderr, /\.agents\/workflow\/handoff\.md/);
  assert.match(blockedSingle.stderr, /--reset/);

  const blockedBatch = runCli(["update", "--host", "agy"], env);
  assert.equal(blockedBatch.status, 1);
  assert.match(blockedBatch.stderr, /skill_modified_batch_blocked/);

  // 6. Dry-run reset shows exact changes without mutating
  const dryReset = runCli(["update", "handoff", "--host", "agy", "--reset", "--dry-run", "--json"], env);
  assert.equal(dryReset.status, 0, dryReset.stderr);
  const dryResetData = JSON.parse(dryReset.stdout);
  assert.deepEqual(dryResetData.results[0].changes.updated, ["SKILL.md"]);
  assert.deepEqual(dryResetData.results[0].changes.removed, ["project-notes.md"]);
  assert.notEqual(await lstatOrNull(extraFile), null);

  // 7. Real --reset restores upstream, removes extra file, and re-locks read-only
  const realReset = runCli(["update", "handoff", "--host", "agy", "--reset", "--json"], env);
  assert.equal(realReset.status, 0, realReset.stderr);
  assert.equal(await lstatOrNull(extraFile), null);
  assert.equal(await isFileReadOnly(handoffSkillMd), true);
  assert.equal(runCli(["status", "--host", "agy", "--json"], env).status, 0);

  // 8. Subset uninstall keeps remaining skills and updates plugin manifest; full uninstall cleans plugin root
  const partialUninstall = runCli(["uninstall", "handoff", "--host", "agy", "--json"], env);
  assert.equal(partialUninstall.status, 0, partialUninstall.stderr);
  const partialData = JSON.parse(partialUninstall.stdout);
  assert.equal(partialData.removed_plugin_root, false);
  assert.equal(await lstatOrNull(path.join(pluginRoot, "skills", "handoff")), null);
  assert.notEqual(await lstatOrNull(pluginJsonDest), null);

  const fullUninstall = runCli(["uninstall", "--all", "--host", "agy", "--json"], env);
  assert.equal(fullUninstall.status, 0, fullUninstall.stderr);
  const fullData = JSON.parse(fullUninstall.stdout);
  assert.equal(fullData.removed_plugin_root, true);
  assert.equal(await lstatOrNull(pluginRoot), null);
});

test("flat-skills host (Claude) coexists safely with third-party skills and fails closed on unmanaged collisions and symlinks", async (t) => {
  const sandbox = await createTempDir("wf-skills-claude-");
  t.after(async () => cleanupTempDir(sandbox));

  const claudeHome = path.join(sandbox, "claude-home");
  const skillsRoot = path.join(claudeHome, "skills");
  const env = { CLAUDE_HOME: claudeHome };

  // Pre-existing unrelated third-party skill
  const thirdPartyDir = path.join(skillsRoot, "playwright");
  await mkdir(thirdPartyDir, { recursive: true });
  await writeFile(path.join(thirdPartyDir, "SKILL.md"), "# Third-party skill\n", "utf8");

  // Pre-existing unmanaged same-name skill
  const unmanagedDir = path.join(skillsRoot, "durable-goal");
  await mkdir(unmanagedDir, { recursive: true });
  await writeFile(path.join(unmanagedDir, "SKILL.md"), "# User custom durable-goal\n", "utf8");

  // 1. Subset install of non-colliding skills succeeds and never touches third-party or unmanaged skills
  const subsetInstall = runCli(["install", "handoff", "solution-research", "--host", "claude", "--json"], env);
  assert.equal(subsetInstall.status, 0, subsetInstall.stderr);
  assert.equal(await readFile(path.join(thirdPartyDir, "SKILL.md"), "utf8"), "# Third-party skill\n");

  // 2. Install colliding with unmanaged durable-goal fails closed without --reset
  const collideInstall = runCli(["install", "durable-goal", "--host", "claude"], env);
  assert.equal(collideInstall.status, 1);
  assert.match(collideInstall.stderr, /skill_already_exists_unmanaged/);
  assert.equal(await readFile(path.join(unmanagedDir, "SKILL.md"), "utf8"), "# User custom durable-goal\n");

  // 3. Update & uninstall ALWAYS fail closed on unmanaged directory (even with --reset)
  const collideUpdate = runCli(["update", "durable-goal", "--host", "claude", "--reset"], env);
  assert.equal(collideUpdate.status, 1);
  assert.match(collideUpdate.stderr, /skill_unmanaged/);

  const collideUninstall = runCli(["uninstall", "durable-goal", "--host", "claude", "--reset"], env);
  assert.equal(collideUninstall.status, 1);
  assert.match(collideUninstall.stderr, /skill_unmanaged/);

  // 4. Symlink/Junction target is strictly refused
  const outsideDir = path.join(sandbox, "outside-design");
  await mkdir(outsideDir, { recursive: true });
  await writeFile(path.join(outsideDir, "SKILL.md"), "# Outside\n", "utf8");
  const junctionTarget = path.join(skillsRoot, "design-resource");
  await symlink(outsideDir, junctionTarget, process.platform === "win32" ? "junction" : "dir");

  const symlinkInstall = runCli(["install", "design-resource", "--host", "claude", "--reset"], env);
  assert.equal(symlinkInstall.status, 1);
  assert.match(symlinkInstall.stderr, /symlink_target_forbidden|skill_target_symlink_forbidden/);
  assert.equal(await readFile(path.join(outsideDir, "SKILL.md"), "utf8"), "# Outside\n");

  // 5. Uninstalling managed skills preserves third-party skill and unmanaged skill untouched
  const uninstallManaged = runCli(["uninstall", "handoff", "solution-research", "--host", "claude", "--json"], env);
  assert.equal(uninstallManaged.status, 0, uninstallManaged.stderr);
  assert.equal(await readFile(path.join(thirdPartyDir, "SKILL.md"), "utf8"), "# Third-party skill\n");
  assert.equal(await readFile(path.join(unmanagedDir, "SKILL.md"), "utf8"), "# User custom durable-goal\n");
});

test("--no-readonly installs writable files and passes status without read-only drift", async (t) => {
  const sandbox = await createTempDir("wf-skills-rw-");
  t.after(async () => cleanupTempDir(sandbox));

  const targetDir = path.join(sandbox, "custom-skills");
  const installed = runCli([
    "install",
    "development-execution",
    "--target",
    targetDir,
    "--no-readonly",
    "--json",
  ]);
  assert.equal(installed.status, 0, installed.stderr);
  const skillMd = path.join(targetDir, "development-execution", "SKILL.md");
  assert.equal(await isFileReadOnly(skillMd), false);

  const statusRes = runCli(["status", "--target", targetDir, "--json"]);
  assert.equal(statusRes.status, 0, statusRes.stderr);
  const statusData = JSON.parse(statusRes.stdout);
  assert.equal(statusData.ok, true);
});

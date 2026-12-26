import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CAPTURE_CLI = path.join(REPO_ROOT, "skills", "design-resource", "scripts", "capture.mjs");
const FIXTURE_DIR = path.join(REPO_ROOT, "tests", "fixtures", "design-capture");
const FIXTURE_CONFIG = path.join(FIXTURE_DIR, "scenes.json");
const OUT_DIR = path.join(FIXTURE_DIR, ".capture");

test("capture.mjs detects every planted defect in the fixture without false positives", async () => {
  const res = spawnSync(process.execPath, [CAPTURE_CLI, "--config", FIXTURE_CONFIG], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    windowsHide: true,
    timeout: 120000,
  });
  // Fixtures intentionally contain [A] defects, so capture.mjs must exit 1 (not 0, 2, or 3).
  assert.equal(
    res.status,
    1,
    `capture.mjs should exit 1 on planted [A] defects, got ${res.status}\nstdout:\n${res.stdout}\nstderr:\n${res.stderr}`,
  );

  const report = JSON.parse(await readFile(path.join(OUT_DIR, "report.json"), "utf8"));
  await access(path.join(OUT_DIR, "report.md"));
  await access(path.join(OUT_DIR, "contact-sheet-1.png"));

  const byName = new Map(report.scenes.map((s) => [s.name, s]));
  for (const name of ["home-default", "home-wide-banner", "desktop-dark", "hesitant-hero", "layout-defects"]) {
    assert.ok(byName.has(name), `Missing scene "${name}" in report.json`);
    await access(path.join(OUT_DIR, `${name}.png`));
  }

  const rulesOf = (name) => byName.get(name).findings.map((f) => `${f.severity}:${f.rule}`);
  const findRule = (name, rule) => byName.get(name).findings.filter((f) => f.rule === rule);

  // 1. Existing fixture scenes: all planted rules caught, zero false positives from new layout rules.
  const homeRules = new Set(rulesOf("home-default"));
  for (const expected of [
    "A:broken-image",
    "A:placeholder-text",
    "A:overlap-critical",
    "A:overlap-control",
    "C:font-sizes",
    "C:type-half-step",
    "C:cjk-italic",
    "C:cjk-leading",
    "C:hairline-borders",
    "C:nested-cards",
    "C:concentric-radius",
    "C:icon-fill",
    "C:touch-target",
    "C:contrast",
    "C:gray-temperature",
    "C:transition-all",
  ]) {
    assert.ok(homeRules.has(expected), `home-default missed expected finding ${expected}`);
  }
  for (const cleanScene of ["home-default", "home-wide-banner", "desktop-dark", "hesitant-hero"]) {
    for (const newRule of ["edge-hug", "rail-inset", "corner-mismatch", "axis-near-miss"]) {
      assert.equal(
        findRule(cleanScene, newRule).length,
        0,
        `False positive ${newRule} on ${cleanScene}: ${JSON.stringify(findRule(cleanScene, newRule))}`,
      );
    }
  }

  const wideRules = new Set(rulesOf("home-wide-banner"));
  assert.ok(wideRules.has("A:overflow-x"), "home-wide-banner missed A:overflow-x");
  assert.ok(wideRules.has("A:step-failed"), "home-wide-banner missed A:step-failed");

  const darkRules = new Set(rulesOf("desktop-dark"));
  assert.ok(darkRules.has("A:console-error"), "desktop-dark missed A:console-error");
  assert.ok(darkRules.has("A:page-exception"), "desktop-dark missed A:page-exception");
  assert.ok(darkRules.has("C:cjk-measure"), "desktop-dark missed C:cjk-measure");

  const heroRules = new Set(rulesOf("hesitant-hero"));
  assert.ok(heroRules.has("C:type-hero-jump"), "hesitant-hero missed C:type-hero-jump");

  // 2. New layout-defects scene: every newly added check fires accurately and data-bleed stays exempt.
  const decisionAsserts = findRule("layout-defects", "decision-assert");
  assert.equal(
    decisionAsserts.length,
    1,
    `Expected exactly 1 failed decision-assert (and later asserts passing), got: ${JSON.stringify(decisionAsserts)}`,
  );
  assert.match(decisionAsserts[0].detail, /观测夜/u);

  const edgeHugs = findRule("layout-defects", "edge-hug");
  assert.equal(edgeHugs.length, 1, `Expected only p.flush to trigger edge-hug (data-bleed exempt), got: ${JSON.stringify(edgeHugs)}`);
  assert.equal(edgeHugs[0].severity, "A");
  assert.equal(edgeHugs[0].selector, "p.flush");

  const railInsets = findRule("layout-defects", "rail-inset");
  assert.equal(railInsets.length, 2, `Expected 2 rail-inset findings (.rail + .rail2), got: ${JSON.stringify(railInsets)}`);
  assert.ok(railInsets.every((f) => f.severity === "A"));

  const cornerMismatches = findRule("layout-defects", "corner-mismatch");
  assert.equal(cornerMismatches.length, 1, `Expected 1 corner-mismatch (.square), got: ${JSON.stringify(cornerMismatches)}`);

  const axisNearMisses = findRule("layout-defects", "axis-near-miss");
  assert.equal(axisNearMisses.length, 1, `Expected 1 axis-near-miss (p.nudge), got: ${JSON.stringify(axisNearMisses)}`);

  const offTokens = findRule("layout-defects", "off-token");
  assert.equal(offTokens.length, 3, `Expected 3 off-token findings (font-size, color, radius), got: ${JSON.stringify(offTokens)}`);
});

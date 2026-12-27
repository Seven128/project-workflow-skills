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

const NEW_CRAFT_RULES = [
  "text-clip",
  "focus-outline-none",
  "tabular-nums",
  "dark-pure-contrast",
  "cjk-latin-font-stack",
];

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
  const reportMd = await readFile(path.join(OUT_DIR, "report.md"), "utf8");
  assert.match(reportMd, /contact-sheet:.*contact-sheet-1\.png/u, "report.md must surface generated contact-sheet filename(s)");
  await access(path.join(OUT_DIR, "contact-sheet-1.png"));

  const byName = new Map(report.scenes.map((s) => [s.name, s]));
  for (const name of [
    "home-default",
    "home-wide-banner",
    "desktop-dark",
    "hesitant-hero",
    "layout-defects",
    "adversarial-clean-light",
    "adversarial-clean-dark",
    "adversarial-redlight",
    "craft-defects",
    "craft-dark-pure",
    "craft-dark-wrapper",
  ]) {
    assert.ok(byName.has(name), `Missing scene "${name}" in report.json`);
    await access(path.join(OUT_DIR, `${name}.png`));
  }

  const rulesOf = (name) => byName.get(name).findings.map((f) => `${f.severity}:${f.rule}`);
  const findRule = (name, rule) => byName.get(name).findings.filter((f) => f.rule === rule);

  // 1. Existing fixture scenes: all planted rules caught, zero false positives from layout & new craft rules.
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
    for (const rule of ["edge-hug", "rail-inset", "corner-mismatch", "axis-near-miss", ...NEW_CRAFT_RULES]) {
      assert.equal(
        findRule(cleanScene, rule).length,
        0,
        `False positive ${rule} on ${cleanScene}: ${JSON.stringify(findRule(cleanScene, rule))}`,
      );
    }
  }
  for (const rule of NEW_CRAFT_RULES) {
    assert.equal(
      findRule("layout-defects", rule).length,
      0,
      `False positive ${rule} on layout-defects: ${JSON.stringify(findRule("layout-defects", rule))}`,
    );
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

  // 2. Layout-defects scene: every layout check fires accurately and data-bleed stays exempt.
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

  // 3. Adversarial clean stress scenes: ZERO [A] and ZERO false positives across ALL 5 new craft rules.
  for (const advScene of ["adversarial-clean-light", "adversarial-clean-dark", "adversarial-redlight"]) {
    assert.equal(
      byName.get(advScene).counts.A,
      0,
      `Adversarial clean scene ${advScene} had [A] findings: ${JSON.stringify(byName.get(advScene).findings.filter((f) => f.severity === "A"))}`,
    );
    for (const rule of NEW_CRAFT_RULES) {
      assert.equal(
        findRule(advScene, rule).length,
        0,
        `False positive ${rule} on adversarial scene ${advScene}: ${JSON.stringify(findRule(advScene, rule))}`,
      );
    }
  }

  // 4. Planted craft-defects, craft-dark-pure & craft-dark-wrapper scenes: 100% detection on all 5 new rules.
  const clips = findRule("craft-defects", "text-clip");
  assert.equal(clips.length, 2, `craft-defects expected 2 text-clip findings (direct + nested overflow:hidden), got: ${JSON.stringify(clips)}`);
  assert.ok(clips.some((c) => /sliced-box/.test(c.detail)), `missed direct sliced-box: ${JSON.stringify(clips)}`);
  assert.ok(clips.some((c) => /outer-clip/.test(c.detail)), `missed nested outer-clip: ${JSON.stringify(clips)}`);

  const focusStrips = findRule("craft-defects", "focus-outline-none");
  assert.equal(focusStrips.length, 1, `craft-defects missed focus-outline-none: ${JSON.stringify(focusStrips)}`);
  assert.match(focusStrips[0].detail, /^6 interactive control\(s\)/, `Expected all 6 bare/stripped controls (:is, border:0, override, nested, bare-btn, bare-link), got: ${focusStrips[0].detail}`);

  const tabNums = findRule("craft-defects", "tabular-nums");
  assert.equal(tabNums.length, 4, `craft-defects expected 4 tabular-nums findings (table + 3 live outputs ms/V/W), got: ${JSON.stringify(tabNums)}`);
  assert.ok(tabNums.some((t) => /13\.42 V/.test(t.detail)), "missed SI volt unit in tabular-nums");
  assert.ok(tabNums.some((t) => /48\.6 W/.test(t.detail)), "missed SI watt unit in tabular-nums");

  const cjkLatin = findRule("craft-defects", "cjk-latin-font-stack");
  assert.equal(cjkLatin.length, 1, `craft-defects missed cjk-latin-font-stack: ${JSON.stringify(cjkLatin)}`);
  assert.match(cjkLatin[0].detail, /latin-pill/);
  assert.match(cjkLatin[0].detail, /single-inter-pill/, "Authored single-token Western webfont Inter must trigger cjk-latin-font-stack");
  assert.doesNotMatch(cjkLatin[0].detail, /bare-btn/, "Unstyled UA button Arial must not trigger cjk-latin-font-stack");

  assert.equal(findRule("craft-defects", "dark-pure-contrast").length, 0, "Light mode must not trigger dark-pure-contrast");

  const darkPure = findRule("craft-dark-pure", "dark-pure-contrast");
  assert.equal(darkPure.length, 1, `craft-dark-pure missed dark-pure-contrast: ${JSON.stringify(darkPure)}`);

  const darkWrap = findRule("craft-dark-wrapper", "dark-pure-contrast");
  assert.equal(darkWrap.length, 1, `craft-dark-wrapper missed dark-pure-contrast on full-screen #000 main wrapper: ${JSON.stringify(darkWrap)}`);
});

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
  "type-weight-imbalance",
  "card-void-stretch",
  "top-safe-area",
  "uncaptured-scroll",
  "sibling-gap-mismatch",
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
    "modal-aria-clean",
    "modal-dialog-clean",
    "modal-plain-clean",
    "modal-camel-clean",
    "modal-tw-clean",
    "modal-obf-clean",
    "craft-v3-defects",
    "craft-v3-faint-label",
    "craft-v3-grad-faint",
    "modal-internal-overlap",
    "sr-only-clean",
    "sr-only-visible-nudge",
    "sr-only-static-clip",
    "sr-only-cb-escape",
    "sr-only-scaled-visible",
    "sr-only-focus-visible",
    "safe-scroll-defects",
    "safe-scroll-no-sysbar",
    "safe-scroll-paired-top",
    "safe-scroll-paired-bottom",
    "sibling-gap-defects",
    "sibling-gap-clean",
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

  // 5. Wave 3 modal-layer overlap isolation + type-weight-imbalance + card-void-stretch (positive zero-FP & planted detection)
  for (const cleanModal of [
    "modal-aria-clean",
    "modal-dialog-clean",
    "modal-plain-clean",
    "modal-camel-clean",
    "modal-tw-clean",
    "modal-obf-clean",
  ]) {
    assert.equal(
      byName.get(cleanModal).counts.A,
      0,
      `Open modal scene ${cleanModal} had false-positive [A] findings: ${JSON.stringify(byName.get(cleanModal).findings.filter((f) => f.severity === "A"))}`,
    );
    assert.equal(
      findRule(cleanModal, "type-weight-imbalance").length,
      0,
      `False positive type-weight-imbalance on ${cleanModal}: ${JSON.stringify(findRule(cleanModal, "type-weight-imbalance"))}`,
    );
    assert.equal(
      findRule(cleanModal, "card-void-stretch").length,
      0,
      `False positive card-void-stretch on ${cleanModal}: ${JSON.stringify(findRule(cleanModal, "card-void-stretch"))}`,
    );
  }

  const weightClash = findRule("craft-v3-defects", "type-weight-imbalance");
  assert.equal(weightClash.length, 1, `craft-v3-defects missed type-weight-imbalance (w800 + w300): ${JSON.stringify(weightClash)}`);
  assert.match(weightClash[0].detail, /weight 300/);

  const faintClash = findRule("craft-v3-faint-label", "type-weight-imbalance");
  assert.equal(faintClash.length, 1, `craft-v3-faint-label missed type-weight-imbalance (w800 + low-contrast w400): ${JSON.stringify(faintClash)}`);
  assert.match(faintClash[0].detail, /contrast/);

  const gradFaintClash = findRule("craft-v3-grad-faint", "type-weight-imbalance");
  assert.equal(gradFaintClash.length, 1, `craft-v3-grad-faint missed type-weight-imbalance (w800 + rgba on gradient): ${JSON.stringify(gradFaintClash)}`);
  assert.match(gradFaintClash[0].detail, /alpha/);

  const cardVoids = findRule("craft-v3-defects", "card-void-stretch");
  const expectedVoidIds = ["#void-direct", "#void-flex-inner", "#void-grad", "#void-app-card", "#void-thumb", "#void-subbox"];
  assert.equal(
    cardVoids.length,
    expectedVoidIds.length,
    `craft-v3-defects expected ${expectedVoidIds.length} card-void-stretch findings, got: ${JSON.stringify(cardVoids)}`,
  );
  for (const sel of expectedVoidIds) {
    assert.ok(cardVoids.some((f) => f.selector === sel), `missed ${sel}: ${JSON.stringify(cardVoids)}`);
  }

  const modalInternal = findRule("modal-internal-overlap", "overlap-control");
  assert.equal(modalInternal.length, 1, `modal-internal-overlap must still catch A:overlap-control inside the same open modal: ${JSON.stringify(modalInternal)}`);

  // 6. Accessibility visually-hidden (.sr-only / .visually-hidden) exclusion + visible axis-near-miss preservation
  assert.equal(
    byName.get("sr-only-clean").counts.A,
    0,
    `sr-only-clean had false-positive [A] findings: ${JSON.stringify(byName.get("sr-only-clean").findings.filter((f) => f.severity === "A"))}`,
  );
  assert.equal(
    byName.get("sr-only-clean").counts.C,
    0,
    `sr-only-clean had false-positive [C] findings (3px-offset .sr-only labels/helpers must not trigger axis-near-miss, touch-target, contrast, tabular-nums, or off-token): ${JSON.stringify(byName.get("sr-only-clean").findings.filter((f) => f.severity === "C"))}`,
  );

  const visibleNudge = findRule("sr-only-visible-nudge", "axis-near-miss");
  assert.equal(
    visibleNudge.length,
    1,
    `sr-only-visible-nudge must still detect real visible 3px axis-near-miss: ${JSON.stringify(visibleNudge)}`,
  );
  assert.equal(visibleNudge[0].selector, "#visible-nudge");

  const staticClipLeak = findRule("sr-only-static-clip", "axis-near-miss");
  assert.equal(
    staticClipLeak.length,
    1,
    `sr-only-static-clip must not exempt clip:rect(0,0,0,0) on position:static (ignored by CSS): ${JSON.stringify(staticClipLeak)}`,
  );
  assert.equal(staticClipLeak[0].selector, "#static-clip-leak");

  const cbEscape = findRule("sr-only-cb-escape", "axis-near-miss");
  assert.equal(
    cbEscape.length,
    1,
    `sr-only-cb-escape must still audit position:absolute escaping static height:0 overflow:hidden: ${JSON.stringify(cbEscape)}`,
  );
  assert.equal(cbEscape[0].selector, "#abs-escape");

  const scaledVisible = findRule("sr-only-scaled-visible", "axis-near-miss");
  assert.equal(
    scaledVisible.length,
    1,
    `sr-only-scaled-visible must use pre-transform box for clip-path and still catch #scaled-visible-clip: ${JSON.stringify(scaledVisible)}`,
  );
  assert.equal(scaledVisible[0].selector, "#scaled-visible-clip");

  const focusVisible = findRule("sr-only-focus-visible", "touch-target");
  assert.equal(
    focusVisible.length,
    1,
    `sr-only-focus-visible must audit a skip link once :focus restores visibility: ${JSON.stringify(focusVisible)}`,
  );
  assert.equal(focusVisible[0].selector, "a.sr-only-skip");

  // 7. Top safe-area / simulated status-bar intrusion ([A] top-safe-area) & internal tall scroll container coverage ([C] uncaptured-scroll)
  const topStatusHits = findRule("safe-scroll-defects", "top-safe-area");
  assert.equal(
    topStatusHits.length,
    1,
    `safe-scroll-defects must catch floating control intruding into .sysbar: ${JSON.stringify(topStatusHits)}`,
  );
  assert.equal(topStatusHits[0].severity, "A");
  assert.equal(topStatusHits[0].selector, "#floating-action");

  const unscrolledHits = findRule("safe-scroll-defects", "uncaptured-scroll");
  assert.equal(
    unscrolledHits.length,
    1,
    `safe-scroll-defects must flag #drawer-body (and exempt #exempt-box): ${JSON.stringify(unscrolledHits)}`,
  );
  assert.equal(unscrolledHits[0].severity, "C");
  assert.equal(unscrolledHits[0].selector, "#drawer-body");

  const noSysbarHits = findRule("safe-scroll-no-sysbar", "top-safe-area");
  assert.equal(
    noSysbarHits.length,
    1,
    `safe-scroll-no-sysbar must catch clipped floating button while exempting normal <header> nav buttons: ${JSON.stringify(noSysbarHits)}`,
  );
  assert.equal(noSysbarHits[0].selector, "#floating-action");

  for (const pairedScene of ["safe-scroll-paired-top", "safe-scroll-paired-bottom"]) {
    assert.equal(
      byName.get(pairedScene).counts.A,
      0,
      `${pairedScene} had false-positive [A] findings: ${JSON.stringify(byName.get(pairedScene).findings.filter((f) => f.severity === "A"))}`,
    );
    assert.equal(
      findRule(pairedScene, "top-safe-area").length,
      0,
      `False positive top-safe-area on ${pairedScene}: ${JSON.stringify(findRule(pairedScene, "top-safe-area"))}`,
    );
    assert.equal(
      findRule(pairedScene, "uncaptured-scroll").length,
      0,
      `Cross-scene scrolled bottom must clear uncaptured-scroll on ${pairedScene}: ${JSON.stringify(findRule(pairedScene, "uncaptured-scroll"))}`,
    );
  }

  // 8. Sibling gap consistency ([C] sibling-gap-mismatch): catches horizontal & vertical drift while allowing intentional section breaks & data-gap-exempt
  const gapHits = findRule("sibling-gap-defects", "sibling-gap-mismatch");
  assert.equal(
    gapHits.length,
    2,
    `sibling-gap-defects expected 2 sibling-gap-mismatch findings (#row-drift + #stack-drift; #exempt-drift & #section-break exempt), got: ${JSON.stringify(gapHits)}`,
  );
  assert.ok(gapHits.some((f) => f.selector === "#row-drift"), `missed #row-drift: ${JSON.stringify(gapHits)}`);
  assert.ok(gapHits.some((f) => f.selector === "#stack-drift"), `missed #stack-drift: ${JSON.stringify(gapHits)}`);

  assert.equal(
    byName.get("sibling-gap-clean").counts.A,
    0,
    `sibling-gap-clean had false-positive [A] findings: ${JSON.stringify(byName.get("sibling-gap-clean").findings.filter((f) => f.severity === "A"))}`,
  );
  assert.equal(
    findRule("sibling-gap-clean", "sibling-gap-mismatch").length,
    0,
    `False positive sibling-gap-mismatch on sibling-gap-clean: ${JSON.stringify(findRule("sibling-gap-clean", "sibling-gap-mismatch"))}`,
  );

  // 9. Unexpected single-line ellipsis truncation ([C] ellipsis-clip) & open form modal initial focus on close button ([C] modal-focus-close)
  const ellipHits = findRule("ellipsis-defects", "ellipsis-clip");
  assert.equal(
    ellipHits.length,
    1,
    `ellipsis-defects expected 1 ellipsis-clip (#bad-ellipsis; #tooltip-ellipsis & #exempt-ellipsis exempt), got: ${JSON.stringify(ellipHits)}`,
  );
  assert.equal(ellipHits[0].selector, "#bad-ellipsis");

  const modalCloseHits = findRule("modal-focus-close-defect", "modal-focus-close");
  assert.equal(
    modalCloseHits.length,
    1,
    `modal-focus-close-defect expected 1 modal-focus-close on #modal-close-btn, got: ${JSON.stringify(modalCloseHits)}`,
  );
  assert.equal(modalCloseHits[0].selector, "#modal-close-btn");

  for (const cleanScene of ["modal-focus-good-clean", "modal-confirm-no-form-clean"]) {
    assert.equal(
      byName.get(cleanScene).counts.A,
      0,
      `${cleanScene} had false-positive [A] findings: ${JSON.stringify(byName.get(cleanScene).findings.filter((f) => f.severity === "A"))}`,
    );
    assert.equal(
      findRule(cleanScene, "ellipsis-clip").length,
      0,
      `False positive ellipsis-clip on ${cleanScene}: ${JSON.stringify(findRule(cleanScene, "ellipsis-clip"))}`,
    );
    assert.equal(
      findRule(cleanScene, "modal-focus-close").length,
      0,
      `False positive modal-focus-close on ${cleanScene}: ${JSON.stringify(findRule(cleanScene, "modal-focus-close"))}`,
    );
  }
});

#!/usr/bin/env node
import { CliError, EXIT_CODES, PLUGIN_ID } from "../lib/hosts.mjs";
import {
  formatDriftInline,
  installSkills,
  listSkills,
  readPackageVersion,
  statusSkills,
  uninstallSkills,
  updateSkills,
} from "../lib/installer.mjs";

async function main() {
  const [command = "help", ...rest] = process.argv.slice(2);

  if (command === "help" || command === "--help" || command === "-h") {
    console.log(helpText());
    return;
  }

  if (command === "version" || command === "--version" || command === "-v") {
    console.log(await readPackageVersion());
    return;
  }

  if (command === "list") {
    const opts = parseArgs(rest, { allowNames: false, allowAll: false, allowReset: false, allowReadonly: false, allowDryRun: false });
    if (opts.help) { console.log(helpText()); return; }
    const report = await listSkills(opts);
    if (opts.json) {
      console.log(JSON.stringify(report, null, 2));
      return;
    }
    printListReport(report);
    return;
  }

  if (command === "status") {
    const opts = parseArgs(rest, { allowNames: false, allowAll: false, allowReset: false, allowReadonly: false, allowDryRun: false });
    if (opts.help) { console.log(helpText()); return; }
    const report = await statusSkills(opts);
    if (opts.json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      printStatusReport(report);
    }
    if (!report.ok) {
      process.exitCode = EXIT_CODES.failure;
    }
    return;
  }

  if (command === "install") {
    const opts = parseArgs(rest, { allowNames: true, allowAll: true, allowReset: true, allowReadonly: true, allowDryRun: true });
    if (opts.help) { console.log(helpText()); return; }
    const report = await installSkills(opts);
    if (opts.json) {
      console.log(JSON.stringify(report, null, 2));
      return;
    }
    printWriteReport("install", report);
    return;
  }

  if (command === "update") {
    const opts = parseArgs(rest, { allowNames: true, allowAll: true, allowReset: true, allowReadonly: true, allowDryRun: true });
    if (opts.help) { console.log(helpText()); return; }
    const report = await updateSkills(opts);
    if (opts.json) {
      console.log(JSON.stringify(report, null, 2));
      return;
    }
    printWriteReport("update", report);
    return;
  }

  if (command === "uninstall") {
    const opts = parseArgs(rest, { allowNames: true, allowAll: true, allowReset: true, allowReadonly: false, allowDryRun: true });
    if (opts.help) { console.log(helpText()); return; }
    const report = await uninstallSkills(opts);
    if (opts.json) {
      console.log(JSON.stringify(report, null, 2));
      return;
    }
    printUninstallReport(report);
    return;
  }

  throw new CliError(EXIT_CODES.arguments, `Unknown command: ${command}`);
}

function parseArgs(args, flags) {
  const out = {
    names: [],
    all: false,
    reset: false,
    dryRun: false,
    json: false,
    help: false,
    host: undefined,
    target: undefined,
    mode: undefined,
    readonly: undefined,
  };

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--help" || arg === "-h") {
      out.help = true;
      return out;
    }
    if (arg === "--json") {
      out.json = true;
    } else if (arg === "--host") {
      const value = args[i + 1];
      if (!value || value.startsWith("-")) {
        throw new CliError(EXIT_CODES.arguments, "--host requires a value (agy | codex | claude)");
      }
      out.host = value;
      i += 1;
    } else if (arg === "--target") {
      const value = args[i + 1];
      if (!value || value.startsWith("-")) {
        throw new CliError(EXIT_CODES.arguments, "--target requires a directory path");
      }
      out.target = value;
      i += 1;
    } else if (arg === "--mode") {
      const value = args[i + 1];
      if (!value || value.startsWith("-")) {
        throw new CliError(EXIT_CODES.arguments, "--mode requires flat-skills or agy-plugin");
      }
      out.mode = value;
      i += 1;
    } else if (arg === "--all" && flags.allowAll) {
      out.all = true;
    } else if (arg === "--reset" && flags.allowReset) {
      out.reset = true;
    } else if (arg === "--dry-run" && flags.allowDryRun) {
      out.dryRun = true;
    } else if (arg === "--readonly" && flags.allowReadonly) {
      out.readonly = true;
    } else if (arg === "--no-readonly" && flags.allowReadonly) {
      out.readonly = false;
    } else if (arg.startsWith("-")) {
      throw new CliError(EXIT_CODES.arguments, `Unknown argument: ${arg}`);
    } else if (flags.allowNames) {
      out.names.push(arg);
    } else {
      throw new CliError(EXIT_CODES.arguments, `Unexpected positional argument: ${arg}`);
    }
  }
  return out;
}

function formatChangeCounts(changes) {
  const parts = [];
  if (changes.added.length > 0) parts.push(`+${changes.added.length} added`);
  if (changes.updated.length > 0) parts.push(`~${changes.updated.length} updated`);
  if (changes.unchanged.length > 0) parts.push(`=${changes.unchanged.length} unchanged`);
  if (changes.removed.length > 0) parts.push(`-${changes.removed.length} removed`);
  return parts.length > 0 ? parts.join(", ") : "0 files";
}

function printListReport(report) {
  const location = report.plugin_root ?? report.skills_root;
  console.log(`${PLUGIN_ID} v${report.source_version} (host=${report.host}, target=${location}):`);
  if (report.plugin_root_status) {
    const ps = report.plugin_root_status;
    const lockNote = ps.writable_files?.length ? `, ${ps.writable_files.length} unlocked` : "";
    console.log(`  [plugin-root] ${ps.state}${ps.installed_version ? ` v${ps.installed_version}` : ""}${lockNote}`);
  }
  for (const item of report.skills) {
    const ver = item.installed_version ? ` v${item.installed_version}` : "";
    const lock = item.installed ? (item.readonly ? (item.writable_files.length ? ", ro-drift" : ", ro") : ", rw") : "";
    console.log(`  ${item.name} [${item.state}${ver}${lock}; ${item.files.length} files] — ${item.description}`);
    if (item.drift) {
      console.log(`    drift: ${formatDriftInline(item.drift)}`);
    }
  }
}

function printStatusReport(report) {
  printListReport(report);
  if (report.ok) {
    console.log("Status: OK (all managed hashes and read-only locks verified).");
    return;
  }
  console.log(`Status: ISSUES DETECTED (${report.issues.length}):`);
  for (const issue of report.issues) {
    console.log(`  - [${issue.code}] ${issue.message}`);
  }
}

function printWriteReport(verb, report) {
  const location = report.plugin_root ?? report.skills_root;
  if (report.results.length === 0) {
    console.log(`No managed skills ${verb}d at ${location}.`);
  } else {
    const prefix = report.dry_run ? `Planned ${verb} (dry-run)` : `Completed ${verb}`;
    console.log(`${prefix} [host=${report.host}, target=${location}]:`);
    for (const item of report.results) {
      const lockTag = item.readonly ? "readonly" : "writable";
      console.log(`  ${item.action}: ${item.name} -> ${item.target_path} (${formatChangeCounts(item.changes)}; ${lockTag})`);
      if (report.dry_run || item.changes.removed.length > 0) {
        if (item.changes.added.length > 0) console.log(`    add: ${item.changes.added.join(", ")}`);
        if (item.changes.updated.length > 0) console.log(`    update: ${item.changes.updated.join(", ")}`);
        if (item.changes.removed.length > 0) console.log(`    remove: ${item.changes.removed.join(", ")}`);
      }
    }
  }
  if (report.skipped_unmanaged?.length > 0) {
    console.log(`Skipped unmanaged directories: ${report.skipped_unmanaged.join(", ")}`);
  }
  if (report.skipped_not_installed?.length > 0) {
    console.log(`Skipped uninstalled skills: ${report.skipped_not_installed.join(", ")}`);
  }
  if (!report.dry_run && report.mode === "agy-plugin" && report.results.length > 0) {
    console.log("Antigravity picks up global plugins automatically on the next turn (no config.json edit needed).");
    if (report.readonly !== false) {
      console.log("Managed files are locked read-only. On Windows, use 'wf-skills update' / 'wf-skills uninstall' rather than deleting directly from UI.");
    }
  }
}

function printUninstallReport(report) {
  const location = report.plugin_root ?? report.skills_root;
  const prefix = report.dry_run ? "Planned uninstall (dry-run)" : "Completed uninstall";
  console.log(`${prefix} [host=${report.host}, target=${location}]:`);
  for (const item of report.results) {
    console.log(`  ${item.action}: ${item.name} (${item.target_path})`);
  }
  if (report.removed_plugin_root) {
    console.log(`  ${report.dry_run ? "planned-remove" : "removed"} plugin root: ${report.plugin_root}`);
  }
  if (report.skipped_not_installed.length > 0) {
    console.log(`Skipped uninstalled skills: ${report.skipped_not_installed.join(", ")}`);
  }
}

function helpText() {
  return `${PLUGIN_ID} CLI (wf-skills)

Commands:
  list      [--host agy|codex|claude | --target <dir> [--mode flat-skills|agy-plugin]] [--json]
  status    [--host agy|codex|claude | --target <dir> [--mode flat-skills|agy-plugin]] [--json]
  install   (<name>... | --all) [--host ...] [--readonly | --no-readonly] [--reset] [--dry-run] [--json]
  update    [<name>... | --all] [--host ...] [--readonly | --no-readonly] [--reset] [--dry-run] [--json]
  uninstall (<name>... | --all) [--host ...] [--reset] [--dry-run] [--json]
  version   Print plugin version

Defaults:
  --host defaults to 'agy' (~/.gemini/config/plugins/${PLUGIN_ID}/).
  --readonly defaults to ON (managed files locked 0444 / Windows ReadOnly).
  Every installed skill records SHA-256 hashes in .workflow-skill.json and fails closed on local drift or unmanaged collisions.
  Keep project-specific rules in <repo>/.agents/workflow/<skill>.md rather than editing global plugin files.`;
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`wf-skills: ${message}`);
  process.exitCode = error instanceof CliError ? error.exitCode : EXIT_CODES.failure;
});

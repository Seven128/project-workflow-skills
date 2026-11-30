import os from "node:os";
import path from "node:path";

export const PLUGIN_ID = "project-workflow-skills";

export const SUPPORTED_HOSTS = ["agy", "codex", "claude"];

export class CliError extends Error {
  constructor(exitCode, message) {
    super(message);
    this.exitCode = exitCode;
  }
}

export const EXIT_CODES = {
  ok: 0,
  failure: 1,
  arguments: 2,
};

export function resolveHostTarget(options = {}) {
  const { host, target, mode } = options;
  if (host && target) {
    throw new CliError(
      EXIT_CODES.arguments,
      "Specify either --host <agy|codex|claude> or --target <dir>, not both.",
    );
  }
  if (target !== undefined) {
    const trimmed = String(target).trim();
    if (!trimmed || trimmed.includes("\0")) {
      throw new CliError(EXIT_CODES.arguments, `Invalid --target directory: ${target}`);
    }
    const resolvedTarget = path.resolve(expandHome(trimmed));
    const resolvedMode = mode ?? "flat-skills";
    if (resolvedMode !== "flat-skills" && resolvedMode !== "agy-plugin") {
      throw new CliError(
        EXIT_CODES.arguments,
        `Unsupported --mode: ${resolvedMode}. Expected flat-skills or agy-plugin.`,
      );
    }
    if (resolvedMode === "agy-plugin") {
      return {
        host: "agy",
        mode: "agy-plugin",
        pluginRoot: resolvedTarget,
        skillsRoot: path.join(resolvedTarget, "skills"),
      };
    }
    return {
      host: "custom",
      mode: "flat-skills",
      pluginRoot: null,
      skillsRoot: resolvedTarget,
    };
  }

  const normalizedHost = (host ?? "agy").trim().toLowerCase();
  if (!SUPPORTED_HOSTS.includes(normalizedHost)) {
    throw new CliError(
      EXIT_CODES.arguments,
      `Unknown host "${host}". Supported hosts: ${SUPPORTED_HOSTS.join(", ")}.`,
    );
  }

  const home = os.homedir();
  if (normalizedHost === "agy") {
    const agyConfigDir = process.env.AGY_CONFIG_DIR
      ? path.resolve(expandHome(process.env.AGY_CONFIG_DIR))
      : path.join(home, ".gemini", "config");
    const pluginRoot = path.join(agyConfigDir, "plugins", PLUGIN_ID);
    return {
      host: "agy",
      mode: "agy-plugin",
      pluginRoot,
      skillsRoot: path.join(pluginRoot, "skills"),
    };
  }

  if (normalizedHost === "codex") {
    const codexHome = process.env.CODEX_HOME
      ? path.resolve(expandHome(process.env.CODEX_HOME))
      : path.join(home, ".codex");
    return {
      host: "codex",
      mode: "flat-skills",
      pluginRoot: null,
      skillsRoot: path.join(codexHome, "skills"),
    };
  }

  const claudeHome = process.env.CLAUDE_HOME
    ? path.resolve(expandHome(process.env.CLAUDE_HOME))
    : path.join(home, ".claude");
  return {
    host: "claude",
    mode: "flat-skills",
    pluginRoot: null,
    skillsRoot: path.join(claudeHome, "skills"),
  };
}

function expandHome(inputPath) {
  if (inputPath === "~") return os.homedir();
  if (inputPath.startsWith("~/") || inputPath.startsWith("~\\")) {
    return path.join(os.homedir(), inputPath.slice(2));
  }
  return inputPath;
}

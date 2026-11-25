import { fileURLToPath } from "node:url";
import type { AstroIntegration } from "astro";
import type { GateOptions } from "./types.js";
import { formatReport, loadGateOptions, runGates } from "./gates/index.js";

/**
 * Runs the gates after every `astro build` and fails the build on any error.
 * Settings come from quality/gates.json and src/config/compliance.json; `overrides` wins over both.
 * Set SKIP_GATES=1 to skip (local debugging only).
 */
export default function siteKit(overrides: Partial<GateOptions> = {}): AstroIntegration {
  let root = process.cwd();
  return {
    name: "aeo-site-kit",
    hooks: {
      "astro:config:done": ({ config }) => {
        root = fileURLToPath(config.root);
      },
      "astro:build:done": async ({ dir, logger }) => {
        if (process.env.SKIP_GATES === "1") {
          logger.warn("SKIP_GATES=1: gates skipped. Never ship a build like this.");
          return;
        }
        const options = { ...loadGateOptions(root), ...overrides, root };
        const report = runGates(fileURLToPath(dir), options);
        const [summary, ...rest] = formatReport(report);
        logger.info(summary ?? "");
        for (const line of rest) {
          if (line.trimStart().startsWith("error")) logger.error(line.trim());
          else logger.warn(line.trim());
        }
        if (report.errors.length) {
          throw new Error(`${report.errors.length} gate error(s). Fix them before shipping (see .claude/rules/quality-gates.md).`);
        }
      },
    },
  };
}

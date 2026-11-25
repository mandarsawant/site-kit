import { existsSync, mkdirSync, readFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import type { ComplianceOptions, GateOptions, GateReport, SiteManifest } from "../types.js";
import { buildCtx } from "./model.js";
import {
  checkBudgets, checkCompliance, checkFreshness, checkMeta, checkProduction, checkSchema, checkSitemap, checkStyle, checkUrls,
} from "./checks.js";

const readJson = <T>(file: string): T | undefined => (existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T) : undefined);

type Profiles = {
  active: string;
  profiles: Record<string, { banned?: string[]; warnWords?: string[] }>;
};

/**
 * Reads the site's gate settings: quality/gates.json, the active profile in src/config/compliance.json,
 * exceptions in compliance/allow.json and the warning baseline in quality/baseline.json.
 */
export function loadGateOptions(root: string): GateOptions {
  const base = readJson<GateOptions>(join(root, "quality/gates.json")) ?? {};
  const profiles = readJson<Profiles>(join(root, "src/config/compliance.json"));
  const profile = profiles?.profiles[profiles.active];
  if (profiles && !profile) throw new Error(`src/config/compliance.json: active profile "${profiles.active}" is not defined`);
  const allow = readJson<NonNullable<ComplianceOptions["allow"]>>(join(root, "compliance/allow.json"));
  return {
    ...base,
    root,
    baselineFile: base.baselineFile ?? join(root, "quality/baseline.json"),
    compliance: {
      ...base.compliance,
      banned: [...(profile?.banned ?? []), ...(base.compliance?.banned ?? [])],
      warnWords: [...(profile?.warnWords ?? []), ...(base.compliance?.warnWords ?? [])],
      allow: [...(allow ?? []), ...(base.compliance?.allow ?? [])],
    },
  };
}

/** Runs every gate on a built site. Never throws for findings: read report.errors. */
export function runGates(dist: string, options: GateOptions = {}): GateReport {
  const root = options.root ?? process.cwd();
  const name = options.manifestFile ?? "site-manifest.json";
  const inDist = join(dist, name);
  const cached = join(root, ".astro", name);
  const manifestPath = existsSync(inDist) ? inDist : cached;
  const manifest = readJson<SiteManifest>(manifestPath);
  if (!manifest) {
    return {
      pages: 0,
      errors: [{ gate: "setup", level: "error", message: `${name} not found in ${dist}. Add src/pages/${name}.ts (see the kit README).` }],
      warnings: [],
      warningCounts: {},
    };
  }
  const ctx = buildCtx(dist, root, options, manifest);
  checkUrls(ctx);
  checkMeta(ctx);
  checkSchema(ctx);
  checkSitemap(ctx);
  checkCompliance(ctx);
  checkStyle(ctx);
  checkFreshness(ctx);
  checkBudgets(ctx);
  checkProduction(ctx);

  // The manifest is for the gates and tests, not for visitors: move it out of the deploy.
  if (!options.keepManifest && manifestPath === inDist) {
    mkdirSync(join(root, ".astro"), { recursive: true });
    renameSync(inDist, cached);
  }

  const errors = ctx.issues.filter((i) => i.level === "error");
  const warnings = ctx.issues.filter((i) => i.level === "warning");
  const warningCounts: Record<string, number> = {};
  for (const w of warnings) warningCounts[w.gate] = (warningCounts[w.gate] ?? 0) + 1;
  const baseline = options.baselineFile ? readJson<Record<string, number>>(options.baselineFile) : undefined;
  if (baseline) {
    for (const [gate, count] of Object.entries(warningCounts)) {
      const allowed = baseline[gate] ?? 0;
      if (count > allowed) {
        errors.push({ gate: "baseline", level: "error", message: `${gate} warnings rose from ${allowed} to ${count}. Fix them, or raise quality/baseline.json on purpose.` });
      }
    }
  }
  return { pages: ctx.pages.size, errors, warnings, warningCounts };
}

export function formatReport(r: GateReport): string[] {
  const lines = [`Gates: ${r.pages} pages checked, ${r.errors.length} errors, ${r.warnings.length} warnings`];
  for (const i of [...r.errors, ...r.warnings]) {
    lines.push(`  ${i.level === "error" ? "error  " : "warning"}  ${i.gate.padEnd(16)} ${i.path ?? ""}  ${i.message}`);
  }
  return lines;
}

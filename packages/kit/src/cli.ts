#!/usr/bin/env node
import { resolve } from "node:path";
import { formatReport, loadGateOptions, runGates } from "./gates/index.js";

const args = process.argv.slice(2);
const dist = resolve(args.find((a) => !a.startsWith("--")) ?? "dist");
const root = process.cwd();
const report = runGates(dist, { ...loadGateOptions(root), root, keepManifest: args.includes("--keep-manifest") });
for (const line of formatReport(report)) console.log(line);
process.exit(report.errors.length ? 1 : 0);

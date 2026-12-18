#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { loadAuditQa } from "./engine.mjs";

const target = path.resolve(process.argv[2] || "projects/snow-white/output/snow-white-commercial-final.json");
const audit = await loadAuditQa();
const doc = JSON.parse(fs.readFileSync(target, "utf8"));
const res = audit(doc, { strictCore: true });
console.log(`[vectorfilm-works QA] ${path.basename(target)}: ${res.ok ? "PASS" : "FAIL"} (${res.score}/100, errors=${res.errors}, warnings=${res.warnings})`);
if (!res.ok) {
  for (const it of res.issues) console.error(`  [${it.severity}] ${it.code} @ ${it.target}: ${it.message}`);
  process.exit(1);
}

#!/usr/bin/env node
const { readFileSync } = require("node:fs");
const { attachNativeResults, inventory } = require("#inventory");

const args = process.argv.slice(process.argv[2] === "--" ? 3 : 2);
const report = inventory();
if (args.length) {
  if (args.length !== 2 || args[0] !== "--results") {
    throw new Error("Usage: ./__inventory.cjs [--results <jest-report.json>]");
  }
  attachNativeResults(report, JSON.parse(readFileSync(args[1], "utf8")));
}
process.stdout.write(JSON.stringify(report, null, 2) + "\n");

#!/usr/bin/env node
import { auditOrdinaryWebReports } from "#audit";

const report = auditOrdinaryWebReports(process.argv.slice(2));
console.log(JSON.stringify(report, null, 2));
if (report.problems.length) {
  console.error(
    `Conformance audit failed with ${report.problems.length} problems. See the audit JSON.`,
  );
  process.exitCode = 1;
}

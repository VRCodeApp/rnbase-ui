import { execFileSync } from "node:child_process";
import { copyFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export function verifyConsumer(directory, state) {
  const fixture = join(directory, "packed-consumer.mjs");
  copyFileSync(fileURLToPath(import.meta.resolve("#packed-consumer")), fixture);
  for (const conditions of [[], ["--conditions=browser"]]) {
    execFileSync(process.execPath, [...conditions, fixture, state.versions.react], {
      cwd: directory,
      stdio: "inherit",
    });
  }
}

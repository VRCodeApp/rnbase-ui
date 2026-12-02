import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { relative } from "node:path";
import { asWorkspacePath, upstreamRuntime } from "#inventory";
import { upstream, workspace } from "#paths";

const upstreamFiles = new Set(upstreamRuntime);

export function indexedUpstreamRevision() {
  const path = asWorkspacePath(upstream);
  const entry = execFileSync("git", ["ls-files", "--stage", "--", path], {
    cwd: workspace,
    encoding: "utf8",
  }).trimEnd();
  const [gitlink, indexedPath] = entry.split("\t");
  const revision = /^160000 ([a-f0-9]+) 0$/.exec(gitlink)?.[1];
  if (!revision || indexedPath !== path) {
    throw new Error(`The upstream gitlink is missing from the workspace index: ${path}`);
  }
  return revision;
}

export function fingerprintUpstreamCases(testResults) {
  const rows = testResults
    .filter(({ name }) => upstreamFiles.has(name))
    .flatMap(({ name, assertionResults }) => {
      const file = relative(upstream, name).replaceAll("\\", "/");
      return assertionResults.map(({ ancestorTitles, title }) =>
        JSON.stringify([file, ancestorTitles, title]),
      );
    });
  return {
    count: rows.length,
    sha256: createHash("sha256").update(rows.sort().join("\n")).digest("hex"),
  };
}

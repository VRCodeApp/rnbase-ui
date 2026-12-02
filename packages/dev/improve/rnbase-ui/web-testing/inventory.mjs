import { relative } from "node:path";
import { files, upstream, upstreamReact, workspace, workspaceHarness } from "#paths";

export const upstreamRuntime = files(upstreamReact, "{src,test}/**/*.test.{js,jsx,ts,tsx,mts,cts}");
export const upstreamTypeSpecs = files(upstreamReact, "{src,test}/**/*.spec.{ts,tsx,mts,cts}");
export const upstreamPublicTypes = files(upstream, "test/public-types/**/*.{ts,tsx,mts,cts}");
export const harnessRuntime = files(workspaceHarness, "*.test.{js,jsx,ts,tsx,mts,cts}");
export const runtimeFiles = [...upstreamRuntime, ...harnessRuntime];

export function asWorkspacePath(file) {
  return relative(workspace, file).replaceAll("\\", "/");
}

export function selectFiles(files, filters) {
  return files.filter(
    (file) => filters.length === 0 || filters.some((filter) => file.includes(filter)),
  );
}

import { existsSync, globSync, readFileSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

export const harness = import.meta.dirname;
export const workspace =
  process.env.RNBASE_UI_WEB_SOURCE_WORKSPACE ?? resolve(harness, "../../../../../..");
export const workspaceHarness = join(workspace, "packages/dev/improve/rnbase-ui/testing/web");
export const upstream = join(workspace, "repos/com/github/mui/base-ui");
export const upstreamReact = join(upstream, "packages/react");
export const upstreamSource = join(upstreamReact, "src");
export const upstreamUtilsPackage = join(upstream, "packages/utils");
export const upstreamUtils = join(upstreamUtilsPackage, "src");
export const generated = join(workspace, "npm/@rnbase-ui/react");
export const generatedUtils = join(workspace, "npm/@rnbase-ui/utils");
export const webDist = join(generated, "dist/web");
export const webTypes = join(generated, "dist/types/web");

export function isInside(file, directory) {
  const path = relative(directory, file);
  return path !== "" && path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path);
}

export function readManifest(directory) {
  return JSON.parse(readFileSync(join(directory, "package.json"), "utf8"));
}

export function findSource(path) {
  const stem = path.replace(/\.[cm]?js$/, "");
  return [
    path,
    `${stem}.ts`,
    `${stem}.tsx`,
    `${stem}.js`,
    join(path, "index.ts"),
    join(path, "index.tsx"),
  ].find((file) => statSync(file, { throwIfNoEntry: false })?.isFile());
}

export function isTestSource(file) {
  return /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(file) || /(?:^|\/)test-utils\.[jt]sx?$/.test(file);
}

export function toGeneratedSource(file, lane = webDist) {
  return join(lane, relative(upstreamSource, file).replace(/\.[cm]?[jt]sx?$/, ".js"));
}

export function requireWebFile(path, origin, compiled = webDist) {
  if (!isInside(path, compiled) || !existsSync(path)) {
    throw new Error(
      `Missing generated web module for ${origin}: ${path}. Run vp run build:rn first.`,
    );
  }
  return path;
}

export function relativeImport(source, importer) {
  if (source.startsWith(".")) return resolve(dirname(importer), source);
  if (isAbsolute(source)) return source;
  return undefined;
}

export function files(directory, pattern) {
  return globSync(pattern, { cwd: directory })
    .map((file) => join(directory, file))
    .sort();
}

import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import {
  findSource,
  harness,
  isInside,
  isTestSource,
  readManifest,
  relativeImport,
  requireWebFile,
  toGeneratedSource,
  upstream,
  upstreamReact,
  upstreamSource,
  upstreamUtils,
  upstreamUtilsPackage,
  workspaceHarness,
} from "#paths";

const barePackage = /^(?:@[^/]+\/)?[^/]+/;
const componentPackage = /^(?:@base-ui\/react|@rnbase-ui\/react)(?=\/|$)/;
const utilsExports = readManifest(upstreamUtilsPackage).exports;
const testDependencies = new Set(Object.keys(readManifest(harness).devDependencies));
const hostedDependencies = new Set(["react", "react-dom"]);
const hostImporter = join(harness, "vitest.config.mjs");

export function componentExport(name) {
  if (!componentPackage.test(name)) return undefined;
  return name.replace(componentPackage, ".");
}

export function selectExport(entry, conditions) {
  if (typeof entry === "string") return entry;
  if (!entry || typeof entry !== "object") return undefined;
  for (const [condition, value] of Object.entries(entry)) {
    if (conditions.has(condition) || condition === "default") {
      const result = selectExport(value, conditions);
      if (result) return result;
    }
  }
  return undefined;
}

export function utilitySource(name, importer) {
  if (name.startsWith("@base-ui/utils/")) {
    const subpath = name.slice("@base-ui/utils/".length);
    const entry = Object.hasOwn(utilsExports, `./${subpath}`)
      ? utilsExports[`./${subpath}`]
      : utilsExports["./*"].replace("*", subpath);
    return typeof entry === "string" ? join(upstreamUtilsPackage, entry) : undefined;
  }
  if (importer) {
    const candidate = relativeImport(name, importer);
    if (candidate && isInside(candidate, upstreamUtils)) return findSource(candidate);
  }
  return undefined;
}

export function generatedWebResolution(artifact) {
  const manifest = readManifest(artifact);
  const compiled = join(artifact, "dist/web");
  const utilities = dirname(
    createRequire(join(artifact, "package.json")).resolve("@rnbase-ui/utils/package.json"),
  );
  const compiledUtilities = join(utilities, "dist/web");
  const utilityManifest = readManifest(utilities);
  const positioning = join(compiled, "@floating-ui/react-dom.js");
  const conditions = new Set(["browser", "import"]);
  const webFile = (file, source) => requireWebFile(file, source, compiled);

  return {
    name: "rnbase-ui-generated-web",
    enforce: "pre",
    async resolveId(source, importer, options) {
      const [id, query = ""] = source.split(/(?=\?)/, 2);
      const from = importer?.split("?")[0];
      if (
        from &&
        isInside(from, compiled) &&
        /^(?:@base-ui\/(?:react|utils)|react-native(?:-web)?)(?:\/|$)/.test(id)
      ) {
        throw new Error(
          `Generated web module imports an unbundled host or original Base UI package: ${from} -> ${id}`,
        );
      }
      const subpath = componentExport(id);
      if (subpath) {
        const entry = selectExport(manifest.exports?.[subpath], conditions);
        if (subpath === "./package.json" && entry === "./package.json") {
          return join(artifact, entry) + query;
        }
        if (entry) return webFile(join(artifact, entry), source) + query;
        throw new Error(`Missing generated package export: ${source}`);
      }

      if (id === "#test-utils") return join(upstreamReact, "test/index.ts");
      // The unchanged upstream positioning test mocks the original package name.
      if (id === "@floating-ui/react-dom" && existsSync(positioning)) {
        return positioning + query;
      }
      if (id.startsWith("@rnbase-ui/utils/")) {
        const name = id.slice("@rnbase-ui/utils".length);
        const target = selectExport(utilityManifest.exports[`.${name}`], conditions);
        if (target === "./package.json") return join(utilities, target) + query;
        if (target)
          return requireWebFile(join(utilities, target), source, compiledUtilities) + query;
        throw new Error(`Missing generated utility export: ${source}`);
      }
      const utility = utilitySource(id, from);
      if (utility) {
        const file = relative(upstreamUtils, utility).replace(/\.[cm]?[jt]sx?$/, ".js");
        return requireWebFile(join(compiledUtilities, file), source, compiledUtilities) + query;
      }
      if (!from) return undefined;
      const candidate = relativeImport(id, from);
      if (candidate && (candidate === upstreamSource || isInside(candidate, upstreamSource))) {
        const file = findSource(candidate);
        // Fixtures and tests retain their original code and original paths.
        // Every other React source module comes from the emitted RN-to-web tree.
        if (file && isTestSource(file)) return file + query;
        if (file) return webFile(toGeneratedSource(file, compiled), source) + query;
        throw new Error(`Cannot resolve upstream React source reference ${source} from ${from}`);
      }

      const dependency = id.match(barePackage)?.[0];
      if (
        dependency &&
        (hostedDependencies.has(dependency) ||
          ((isInside(from, upstream) || isInside(from, workspaceHarness)) &&
            testDependencies.has(dependency)))
      ) {
        return this.resolve(id, hostImporter, { ...options, skipSelf: true });
      }
      return undefined;
    },
    load(id) {
      const file = id.split("?")[0];
      // Catch a production source request even when Vite has already resolved it
      // before handing it to this plugin (e.g. an absolute /@fs URL).
      if (isInside(file, upstreamSource) && !isTestSource(file)) {
        throw new Error(`Original Base UI React source reached the web runner: ${file}`);
      }
      if (isInside(file, upstreamUtils)) {
        throw new Error(`Original Base UI utility source reached the web runner: ${file}`);
      }
      return undefined;
    },
  };
}

export function referenceResolution() {
  const manifest = readManifest(upstreamReact);
  return {
    name: "upstream-react-reference-collection",
    enforce: "pre",
    async resolveId(id, importer, options) {
      if (id.startsWith("@base-ui/react")) {
        const entry = manifest.exports[componentExport(id)];
        if (!entry) throw new Error(`Unknown original component export: ${id}`);
        return join(upstreamReact, entry);
      }
      if (id === "#test-utils") return join(upstreamReact, "test/index.ts");
      const utility = utilitySource(id, importer);
      if (utility) return utility;
      const dependency = id.match(barePackage)?.[0];
      if (
        importer &&
        dependency &&
        (hostedDependencies.has(dependency) ||
          (isInside(importer, upstream) && testDependencies.has(dependency)))
      ) {
        return this.resolve(id, hostImporter, { ...options, skipSelf: true });
      }
      return undefined;
    },
  };
}

import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { patchSources } from "@-/dev.improve.rnbase-ui.codemods";
import { hostTemplates } from "@-/dev.improve.rnbase-ui.host";
import { nativeOverrides, nativePatch, nativePatchTargets } from "@-/dev.improve.rnbase-ui.native";
import { bundleWebHost } from "#bundle-web-host";
import { compile } from "#compile";
import { copySources, relativeSpecifier } from "#files";
import { prepareUtilities, splitUtilities } from "#split-utils";
import { vendorWebPositioning } from "#vendor-web-positioning";
import { verifyHostRenderer } from "#verify-host-renderer";
import { verifyWebImports } from "#verify-web";
import { wrapBundledWebHost, wrapNodeWeb } from "#wrap-node-web";

const workspace = fileURLToPath(new URL("../../../../../", import.meta.url));
const upstream = "repos/com/github/mui/base-ui";
const publicPackage = join(workspace, "npm/@rnbase-ui/react");
const utilityPackage = join(workspace, "npm/@rnbase-ui/utils");

type ExportTarget = { types: string; default: string };
type PublicManifest = {
  exports: Record<
    string,
    | (ExportTarget & {
        "react-native": ExportTarget;
        import: ExportTarget & { browser: ExportTarget; module: ExportTarget; node: ExportTarget };
        require: ExportTarget;
      })
    | string
    | null
  >;
};

export async function buildPackage(output = join(publicPackage, "dist")) {
  const gitlink = execFileSync("git", ["ls-files", "--stage", "--", upstream], {
    cwd: workspace,
    encoding: "utf8",
  });
  const revision = /^160000 ([a-f0-9]+) 0\t/.exec(gitlink)?.[1];
  if (!revision) {
    throw new Error(`The upstream gitlink is missing from the workspace index: ${upstream}`);
  }

  const stage = mkdtempSync(join(publicPackage, ".build-"));
  const sources = mkdtempSync(join(tmpdir(), "rnbase-ui-sources-"));
  const dist = join(stage, "dist");
  const utilityDist = join(stage, "utils");
  const snapshot = join(stage, "upstream");
  try {
    mkdirSync(snapshot);
    const archive = execFileSync(
      "git",
      [
        "-C",
        join(workspace, upstream),
        "archive",
        revision,
        "packages/react",
        "packages/utils",
        "LICENSE",
      ],
      { maxBuffer: 64 * 1024 * 1024 },
    );
    execFileSync("tar", ["-xf", "-", "-C", snapshot], { input: archive });

    const react = join(snapshot, "packages/react");
    const utils = join(snapshot, "packages/utils");
    const reactManifest: { exports: Record<string, string> } = JSON.parse(
      readFileSync(join(react, "package.json"), "utf8"),
    );
    const license = readFileSync(join(snapshot, "LICENSE"));
    for (const dir of [publicPackage, utilityPackage]) {
      if (!license.equals(readFileSync(join(dir, "LICENSE")))) {
        throw new Error(`Update ${dir}/LICENSE from the pinned upstream revision`);
      }
    }

    copySources(join(react, "src"), sources);
    copySources(join(utils, "src"), join(sources, "@base-ui-utils"));
    for (const template of hostTemplates) {
      cpSync(template, join(sources, basename(fileURLToPath(template))));
    }
    const native = fileURLToPath(nativeOverrides);
    if (existsSync(native)) {
      copySources(native, sources);
    }
    for (const target of ["tabs/indicator", "slider/thumb"]) {
      writeFileSync(
        join(sources, target, "prehydrationScript.min.native.ts"),
        'export const script = "";\n',
      );
    }

    const patchedTargets = nativePatchTargets.map((file) => {
      const override = file.replace(/\.tsx?$/, ".native$&");
      const destination = join(sources, override);
      if (existsSync(destination)) {
        throw new Error(`Native JSSG target already has an authored overlay: ${override}`);
      }
      cpSync(join(sources, file), destination);
      return override;
    });
    patchSources(sources, reactManifest.exports, { script: nativePatch, targets: patchedTargets });
    const renderer = readFileSync(join(sources, "internals", "useRenderElement.tsx"), "utf8");
    verifyHostRenderer(renderer);
    cpSync(sources, dist, { recursive: true });
    for (const file of [
      "rn-platform.ts",
      "rn-platform.native.ts",
      "rn-react-dom.ts",
      "rn-react-dom.native.ts",
      "@base-ui-utils/useIsoLayoutEffect.native.ts",
    ]) {
      cpSync(new URL(`./@runtime/${file}.txt`, import.meta.url), join(dist, file));
    }
    const packageEntries = { ...reactManifest.exports, "./host": "./src/host/index.tsx" };
    const modules = Object.values(packageEntries).map((target) =>
      target.replace(/^\.\/src\//, "").replace(/\.tsx?$/, ""),
    );
    for (const module of modules) {
      const entry = join(dist, "@exports", `${module}.ts`);
      mkdirSync(dirname(entry), { recursive: true });
      writeFileSync(
        entry,
        `export * from ${JSON.stringify(relativeSpecifier(entry, join(dist, module)))};\n`,
      );
    }
    const utilities = prepareUtilities(dist, utils);
    compile(dist, undefined, utilities.references);
    splitUtilities(dist, utilityDist);
    await bundleWebHost(dist);
    const manifestPath = join(publicPackage, "package.json");
    vendorWebPositioning(dist, manifestPath);
    const manifest: PublicManifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    const utilsManifest: PublicManifest = JSON.parse(
      readFileSync(join(utilityPackage, "package.json"), "utf8"),
    );
    wrapBundledWebHost(dist);
    wrapNodeWeb(
      dist,
      modules.map((module) => `${module}.js`),
    );
    wrapNodeWeb(
      utilityDist,
      [...utilities.entries.values()].map((module) => `${module}.js`),
    );
    verifyWebImports(join(dist, "web"));
    verifyWebImports(join(utilityDist, "web"));
    validateExports(dist, manifest.exports, Object.keys(packageEntries), "@rnbase-ui/react");
    validateExports(
      utilityDist,
      utilsManifest.exports,
      [...utilities.entries.keys()],
      "@rnbase-ui/utils",
    );
    for (const [name, target] of Object.entries(utilsManifest.exports)) {
      if (target && name !== "./package.json" && !utilities.entries.has(name)) {
        throw new Error(`Unexpected utility export ${name}`);
      }
    }
    installBuilds(stage, [
      [dist, output],
      [utilityDist, join(utilityPackage, "dist")],
    ]);
    console.log(`Generated @rnbase-ui/react and @rnbase-ui/utils from Base UI ${revision}`);
  } finally {
    rmSync(sources, { force: true, recursive: true });
    rmSync(stage, { force: true, recursive: true });
  }
}

function installBuilds(stage: string, builds: [string, string][]) {
  const restore: [string, string][] = [];
  const installed: string[] = [];
  try {
    for (const [index, [source, destination]] of builds.entries()) {
      if (existsSync(destination)) {
        const previous = join(stage, `previous-${index}`);
        renameSync(destination, previous);
        restore.push([previous, destination]);
      }
      renameSync(source, destination);
      installed.push(destination);
    }
  } catch (error) {
    for (const destination of installed) rmSync(destination, { force: true, recursive: true });
    for (const [previous, destination] of restore) renameSync(previous, destination);
    throw error;
  }
}

function validateExports(
  dist: string,
  exports: PublicManifest["exports"],
  upstreamExports: string[],
  name: string,
) {
  for (const entry of upstreamExports) {
    if (!exports[entry]) {
      throw new Error(`Missing upstream export ${entry} in ${name}`);
    }
  }
  for (const [subpath, entry] of Object.entries(exports)) {
    if (!entry || typeof entry === "string") {
      continue;
    }
    for (const branch of [
      entry,
      entry["react-native"],
      entry.import,
      entry.import.browser,
      entry.import.module,
      entry.import.node,
      entry.require,
    ]) {
      for (const target of [branch.types, branch.default]) {
        if (
          !target.startsWith("./dist/") ||
          !existsSync(join(dist, target.slice("./dist/".length)))
        ) {
          throw new Error(`Invalid target ${target} for ${name} export ${subpath}`);
        }
      }
    }
  }
}

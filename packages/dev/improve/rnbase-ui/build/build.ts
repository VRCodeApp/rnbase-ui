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
import { vendorWebPositioning } from "#vendor-web-positioning";
import { verifyHostRenderer } from "#verify-host-renderer";
import { verifyWebImports } from "#verify-web";
import { wrapNodeWeb } from "#wrap-node-web";

const workspace = fileURLToPath(new URL("../../../../../", import.meta.url));
const upstream = "repos/com/github/mui/base-ui";
const publicPackage = join(workspace, "npm/@rnbase-ui/rn");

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
        "packages/utils/src",
        "LICENSE",
      ],
      { maxBuffer: 64 * 1024 * 1024 },
    );
    execFileSync("tar", ["-xf", "-", "-C", snapshot], { input: archive });

    const react = join(snapshot, "packages/react");
    const reactManifest: { exports: Record<string, string> } = JSON.parse(
      readFileSync(join(react, "package.json"), "utf8"),
    );
    if (
      !readFileSync(join(snapshot, "LICENSE")).equals(readFileSync(join(publicPackage, "LICENSE")))
    ) {
      throw new Error("Update the public package LICENSE from the pinned upstream revision");
    }

    copySources(join(react, "src"), sources);
    copySources(join(snapshot, "packages/utils/src"), join(sources, "@base-ui-utils"));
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
    compile(dist);
    await bundleWebHost(dist);
    const manifestPath = join(publicPackage, "package.json");
    vendorWebPositioning(dist, manifestPath);
    const manifest: PublicManifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    wrapNodeWeb(
      dist,
      modules.map((module) => `${module}.js`),
    );
    verifyWebImports(join(dist, "web"));
    validateExports(dist, manifest.exports, packageEntries);
    const previous = join(stage, "previous");
    if (existsSync(output)) {
      renameSync(output, previous);
    }
    try {
      renameSync(dist, output);
    } catch (error) {
      if (!existsSync(output) && existsSync(previous)) {
        renameSync(previous, output);
      }
      throw error;
    }
    console.log(`Generated @rnbase-ui/rn from Base UI ${revision}`);
  } finally {
    rmSync(sources, { force: true, recursive: true });
    rmSync(stage, { force: true, recursive: true });
  }
}

function validateExports(
  dist: string,
  exports: PublicManifest["exports"],
  upstreamExports: Record<string, string>,
) {
  for (const name of Object.keys(upstreamExports)) {
    if (!exports[name]) {
      throw new Error(`Missing upstream export ${name} in @rnbase-ui/rn`);
    }
  }
  for (const [name, entry] of Object.entries(exports)) {
    if (typeof entry === "string") {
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
          throw new Error(`Invalid target ${target} for @rnbase-ui/rn export ${name}`);
        }
      }
    }
  }
}

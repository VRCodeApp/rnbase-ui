import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  cpSync,
  existsSync,
  globSync,
  readFileSync,
  realpathSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import {
  generated,
  generatedUtils,
  readManifest,
  upstream,
  webDist,
  workspace,
} from "@-/dev.improve.rnbase-ui.testing.web";

export const upstreamRequire = createRequire(join(upstream, "package.json"));
export const webRequire = createRequire(
  import.meta.resolve("@-/dev.improve.rnbase-ui.testing.web"),
);

export function pinnedRevision() {
  const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  const revision = git(upstream, "rev-parse", "HEAD");
  const gitlink = git(
    workspace,
    "ls-files",
    "--stage",
    "--",
    relative(workspace, upstream).replaceAll("\\", "/"),
  );
  if (
    gitlink.match(/^160000 ([a-f0-9]+) 0\t/)?.[1] !== revision ||
    git(upstream, "status", "--porcelain")
  ) {
    throw new Error(
      `Integration requires the unchanged upstream checkout at the gitlink pin (${revision}).`,
    );
  }
  return revision;
}

function pnpm(cwd, args) {
  execFileSync("pnpm", args, { cwd, stdio: "inherit", shell: process.platform === "win32" });
}

export function webDigest(dir) {
  const hash = createHash("sha256");
  for (const name of globSync("**/*", { cwd: dir }).sort()) {
    const file = join(dir, name);
    if (!statSync(file).isFile()) continue;
    const contents = readFileSync(file);
    hash.update(JSON.stringify([name.replaceAll("\\", "/"), contents.length]));
    hash.update(contents);
  }
  return hash.digest("hex");
}

export function stageConsumer(directory) {
  const source = process.env.RNBASE_UI_PACKED_ARCHIVE;
  const expectedSha256 = process.env.RNBASE_UI_PACKED_SHA256;
  const utilitySource = process.env.RNBASE_UI_PACKED_UTILS_ARCHIVE;
  const utilitySha256 = process.env.RNBASE_UI_PACKED_UTILS_SHA256;
  const transfer = [source, expectedSha256, utilitySource, utilitySha256];
  if (transfer.some(Boolean) && !transfer.every(Boolean)) {
    throw new Error("Set the supplied React and utils archive paths and their SHA-256 digests.");
  }
  const builtWebDigest = source ? undefined : webDigest(webDist);
  function stageArchive(name, packageRoot, input, expected) {
    const archive = join(directory, `rnbase-ui-${name}.tgz`);
    if (input) {
      if (!input.endsWith(".tgz") || !/^[0-9a-f]{64}$/.test(expected)) {
        throw new Error(`The transferred ${name} package requires a .tgz and a SHA-256 digest.`);
      }
      copyFileSync(input, archive);
    } else {
      pnpm(packageRoot, ["pack", "--ignore-scripts", "--out", archive, "--silent"]);
    }
    const digest = createHash("sha256").update(readFileSync(archive)).digest("hex");
    if (expected && digest !== expected) {
      throw new Error(
        `${name} archive SHA-256 mismatch: expected ${expected}, received ${digest}.`,
      );
    }
    return digest;
  }
  if (!source && !existsSync(join(webDist, "index.js"))) {
    throw new Error("Run vp run build:rn before starting the integration suite.");
  }
  const archiveDigest = stageArchive("react", generated, source, expectedSha256);
  const utilsArchiveDigest = stageArchive("utils", generatedUtils, utilitySource, utilitySha256);
  const upstreamManifest = readManifest(upstream);
  const docsManifest = readManifest(join(upstream, "docs"));
  const reactManifest = readManifest(join(upstream, "packages/react"));
  const dependencies = {
    "@rnbase-ui/react": "file:./rnbase-ui-react.tgz",
    "@rnbase-ui/utils": "file:./rnbase-ui-utils.tgz",
    react: upstreamManifest.devDependencies.react,
    "react-dom": upstreamManifest.devDependencies["react-dom"],
    "@types/react": upstreamManifest.devDependencies["@types/react"],
    "@types/react-dom": docsManifest.devDependencies["@types/react-dom"],
    "@date-fns/tz": reactManifest.devDependencies["@date-fns/tz"],
    "@types/luxon": reactManifest.devDependencies["@types/luxon"],
    "date-fns": reactManifest.devDependencies["date-fns"],
    luxon: reactManifest.devDependencies.luxon,
  };
  writeFileSync(join(directory, "package.json"), JSON.stringify({ private: true, dependencies }));
  writeFileSync(
    join(directory, "pnpm-workspace.yaml"),
    'overrides:\n  "@rnbase-ui/utils": file:./rnbase-ui-utils.tgz\n',
  );
  pnpm(directory, ["install", "--no-frozen-lockfile", "--ignore-scripts", "--prefer-offline"]);
  const artifact = realpathSync(join(directory, "node_modules/@rnbase-ui/react"));
  const installedWeb = join(artifact, "dist/web");
  const { name, publishConfig } = readManifest(artifact);
  if (
    name !== "@rnbase-ui/react" ||
    publishConfig?.access !== "public" ||
    !existsSync(join(installedWeb, "index.js"))
  ) {
    throw new Error(
      "The installed archive must be the public @rnbase-ui/react package with its web build.",
    );
  }
  const digest = webDigest(installedWeb);
  if (builtWebDigest && digest !== builtWebDigest) {
    throw new Error("The packed web modules differ from the build at the start of the run.");
  }
  console.log(
    `React archive SHA-256: ${archiveDigest}\nUtils archive SHA-256: ${utilsArchiveDigest}\nWeb artifact SHA-256: ${digest}`,
  );
  return { artifact, archiveDigest, utilsArchiveDigest, webDigest: digest };
}

export function stageRuntime(run, name) {
  // Browser import-map mocks need the same module path for bare and relative imports.
  const snapshot = join(run.directory, `${name}-packed-runtime`);
  const files = join(snapshot, "dist/web");
  cpSync(join(run.artifact, "dist/web"), files, { recursive: true });
  cpSync(join(run.artifact, "package.json"), join(snapshot, "package.json"));
  symlinkSync(dirname(dirname(run.artifact)), join(snapshot, "node_modules"), "junction");
  if (webDigest(files) !== run.webDigest)
    throw new Error("Runtime preparation changed the packed web modules.");
  return snapshot;
}

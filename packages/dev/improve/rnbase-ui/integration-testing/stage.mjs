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
import { basename, dirname, join, relative } from "node:path";
import {
  generated,
  readManifest,
  upstream,
  webDist,
  workspace,
} from "@-/dev.improve.rnbase-ui.web-testing";

export const upstreamRequire = createRequire(join(upstream, "package.json"));
export const webRequire = createRequire(
  import.meta.resolve("@-/dev.improve.rnbase-ui.web-testing"),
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

function npm(cwd, args) {
  const bin = dirname(process.execPath);
  const npmCli = [
    join(bin, "node_modules/npm/bin/npm-cli.js"),
    join(bin, "../lib/node_modules/npm/bin/npm-cli.js"),
  ].find(existsSync);
  if (npmCli) {
    execFileSync(process.execPath, [npmCli, ...args], { cwd, stdio: "inherit" });
  } else {
    execFileSync("npm", args, { cwd, stdio: "inherit" });
  }
}

function pnpm(cwd, args) {
  execFileSync("pnpm", args, { cwd, stdio: "inherit" });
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
  if (Boolean(source) !== Boolean(expectedSha256)) {
    throw new Error("Set both RNBASE_UI_PACKED_ARCHIVE and RNBASE_UI_PACKED_SHA256.");
  }
  let builtWebDigest;
  if (source) {
    if (!source.endsWith(".tgz") || !/^[0-9a-f]{64}$/.test(expectedSha256)) {
      throw new Error("The transferred package requires a .tgz archive and a SHA-256 hex digest.");
    }
    copyFileSync(source, join(directory, basename(source)));
  } else {
    if (!existsSync(join(webDist, "index.js"))) {
      throw new Error("Run vp run build:rn before starting the integration suite.");
    }
    builtWebDigest = webDigest(webDist);
    if (process.platform === "win32") {
      npm(generated, [
        "pack",
        "--ignore-scripts",
        "--loglevel=error",
        "--pack-destination",
        directory,
      ]);
    } else {
      pnpm(generated, ["pack", "--ignore-scripts", "--pack-destination", directory, "--silent"]);
    }
  }
  const archives = globSync("*.tgz", { cwd: directory });
  if (archives.length !== 1) throw new Error(`Expected one archive, found ${archives.length}.`);
  const archive = join(directory, archives[0]);
  const archiveDigest = createHash("sha256").update(readFileSync(archive)).digest("hex");
  if (expectedSha256 && archiveDigest !== expectedSha256) {
    throw new Error(
      `Archive SHA-256 mismatch: expected ${expectedSha256}, received ${archiveDigest}.`,
    );
  }
  const upstreamManifest = readManifest(upstream);
  const docsManifest = readManifest(join(upstream, "docs"));
  const reactManifest = readManifest(join(upstream, "packages/react"));
  const dependencies = {
    "@rnbase-ui/rn": `file:./${archives[0]}`,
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
  if (process.platform === "win32") {
    npm(directory, ["install", "--ignore-scripts", "--no-audit", "--no-fund", "--prefer-offline"]);
  } else {
    pnpm(directory, [
      "install",
      "--ignore-workspace",
      "--no-frozen-lockfile",
      "--ignore-scripts",
      "--prefer-offline",
    ]);
  }
  const artifact = realpathSync(join(directory, "node_modules/@rnbase-ui/rn"));
  const installedWeb = join(artifact, "dist/web");
  const { name, publishConfig } = readManifest(artifact);
  if (
    name !== "@rnbase-ui/rn" ||
    publishConfig?.access !== "public" ||
    !existsSync(join(installedWeb, "index.js"))
  ) {
    throw new Error(
      "The installed archive must be the public @rnbase-ui/rn package with its web build.",
    );
  }
  const digest = webDigest(installedWeb);
  if (builtWebDigest && digest !== builtWebDigest) {
    throw new Error("The packed web modules differ from the build at the start of the run.");
  }
  console.log(`Installed archive SHA-256: ${archiveDigest}\nWeb artifact SHA-256: ${digest}`);
  return { artifact, archiveDigest, webDigest: digest };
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

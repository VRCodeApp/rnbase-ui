import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

const publicPackage = fileURLToPath(new URL("../../../../../npm/@rnbase-ui/rn", import.meta.url));
const optionalAdapters = new Set([
  "./internals/temporal-adapter-date-fns",
  "./internals/temporal-adapter-luxon",
]);
const adapterPeers = {
  "@date-fns/tz": "1.5.0",
  "@types/luxon": "3.7.6",
  "date-fns": "4.4.0",
  luxon: "3.7.2",
};

export function isOptionalAdapter(entry: string) {
  return optionalAdapters.has(entry);
}

export function packArtifact(scratch: string) {
  const supplied = process.env.RNBASE_UI_TEST_TARBALL;
  if (supplied) {
    copyFileSync(supplied, join(scratch, basename(supplied)));
  } else {
    command("pnpm", ["pack", "--ignore-scripts", "--pack-destination", scratch], publicPackage);
  }
  const archive = readdirSync(scratch).find((file) => file.endsWith(".tgz"));
  assert.ok(archive, "a package tarball is available");
  return archive;
}

export function prepareConsumer(
  scratch: string,
  archive: string,
  profile: "native" | "native-adapters" | "web" | "web-runtime",
) {
  const consumer = join(scratch, profile);
  const native = profile === "native" || profile === "native-adapters";
  mkdirSync(consumer);
  writeFileSync(
    join(consumer, "package.json"),
    JSON.stringify({
      private: true,
      type: "module",
      dependencies: {
        "@rnbase-ui/rn": `file:../${archive}`,
        react: "19.3.1",
        ...(native ? { "react-native": "0.88.1" } : { "react-dom": "19.3.1" }),
        ...(profile === "web-runtime" ? {} : { "@types/react": "19.3.3" }),
        ...(profile === "web" ? { "@types/react-dom": "19.3.0" } : {}),
        ...(profile === "native-adapters" || profile === "web" ? adapterPeers : {}),
      },
    }),
  );
  command(
    "pnpm",
    [
      "install",
      "--offline",
      "--ignore-workspace",
      "--ignore-scripts",
      "--config.auto-install-peers=false",
      "--strict-peer-dependencies",
    ],
    consumer,
  );
  const fromConsumer = createRequire(join(consumer, "package.json"));
  const fromPackage = createRequire(fromConsumer.resolve("@rnbase-ui/rn/package.json"));
  for (const dependency of [
    "@floating-ui/dom",
    "@floating-ui/react-dom",
    ...(native ? ["react-dom", "@types/react-dom"] : ["react-native", "react-native-web"]),
  ]) {
    for (const resolve of [fromConsumer.resolve, fromPackage.resolve]) {
      assert.throws(() => resolve(`${dependency}/package.json`), { code: "MODULE_NOT_FOUND" });
    }
  }
  return consumer;
}

export function command(file: string, args: string[], cwd: string, env?: NodeJS.ProcessEnv) {
  try {
    return execFileSync(file, args, {
      cwd,
      env,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    if (error instanceof Error && "stdout" in error && "stderr" in error) {
      throw new Error(`${error.message}\n${String(error.stdout)}\n${String(error.stderr)}`, {
        cause: error,
      });
    }
    throw error;
  }
}

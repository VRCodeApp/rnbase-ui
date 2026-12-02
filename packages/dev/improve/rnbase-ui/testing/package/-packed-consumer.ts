import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const packages = fileURLToPath(new URL("../../../../../../npm/@rnbase-ui", import.meta.url));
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

export function packArtifacts(scratch: string) {
  function pack(name: "react" | "utils", supplied?: string) {
    const archive = `rnbase-ui-${name}.tgz`;
    const output = join(scratch, archive);
    if (supplied) copyFileSync(supplied, output);
    else command("pnpm", ["pack", "--ignore-scripts", "--out", output], join(packages, name));
    return archive;
  }
  return {
    react: pack("react", process.env.RNBASE_UI_TEST_TARBALL),
    utils: pack("utils", process.env.RNBASE_UI_TEST_UTILS_TARBALL),
  };
}

export function prepareConsumer(
  scratch: string,
  archive: ReturnType<typeof packArtifacts>,
  profile: "native" | "native-adapters" | "web" | "web-runtime",
) {
  const consumer = join(scratch, profile);
  const native = profile === "native" || profile === "native-adapters";
  mkdirSync(consumer);
  writeFileSync(
    join(consumer, "pnpm-workspace.yaml"),
    `overrides:\n  "@rnbase-ui/utils": file:../${archive.utils}\n`,
  );
  writeFileSync(
    join(consumer, "package.json"),
    JSON.stringify({
      private: true,
      type: "module",
      dependencies: {
        "@rnbase-ui/react": `file:../${archive.react}`,
        "@rnbase-ui/utils": `file:../${archive.utils}`,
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
      "--ignore-scripts",
      "--config.auto-install-peers=false",
      "--strict-peer-dependencies",
    ],
    consumer,
  );
  const fromConsumer = createRequire(join(consumer, "package.json"));
  const fromPackage = createRequire(fromConsumer.resolve("@rnbase-ui/react/package.json"));
  assert.equal(
    fromPackage.resolve("@rnbase-ui/utils/package.json"),
    fromConsumer.resolve("@rnbase-ui/utils/package.json"),
    "React and the consumer share one installed copy of utils",
  );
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

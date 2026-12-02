import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { patchReactNativeWebStylesheet } from "@-/dev.improve.rnbase-ui.host";
import { build } from "vite-plus";

const require = createRequire(import.meta.url);
const cwd = dirname(fileURLToPath(import.meta.url));

export async function bundleWebHost(dist: string) {
  const root = dirname(require.resolve("react-native-web/package.json"));
  const manifest = readManifest(root);
  const entry = join(root, "dist/exports/createElement/index.js");
  const stylesheet = join(root, "dist/exports/StyleSheet/dom/createCSSStyleSheet.js");
  const entryFile = join(dist, ".react-native-web-entry.mjs");
  let patched = false;

  writeFileSync(
    entryFile,
    `export { default as unstable_createElement } from ${JSON.stringify(entry)};\n`,
  );
  const result = await build({
    configFile: false,
    logLevel: "error",
    root: cwd,
    build: {
      lib: { entry: entryFile, formats: ["es"], fileName: () => "createElement.js" },
      minify: false,
      target: "es2022",
      write: false,
      rollupOptions: {
        cwd,
        external: /^(react|react-dom)(\/|$)/,
        output: {
          banner: `/*! ${manifest.name}@${manifest.version} createElement. See THIRD-PARTY-NOTICES.txt. */`,
        },
      },
    },
    plugins: [
      {
        name: "rnbase-ui-web-host",
        transform(code, id) {
          if (id !== stylesheet) {
            return undefined;
          }
          const transformed = patchReactNativeWebStylesheet(code);
          if (code === transformed) {
            throw new Error("React Native Web stylesheet patch produced no changes");
          }
          patched = true;
          return transformed;
        },
      },
    ],
  }).finally(() => rmSync(entryFile, { force: true }));

  const bundles = Array.isArray(result) ? result : [result];
  const output = bundles.flatMap((bundle) => ("output" in bundle ? bundle.output : []));
  const [chunk] = output;
  if (
    !patched ||
    output.length !== 1 ||
    chunk?.type !== "chunk" ||
    !chunk.exports.includes("unstable_createElement")
  ) {
    throw new Error("Expected one React Native Web createElement bundle with a patched stylesheet");
  }

  const directory = join(dist, "web", "@react-native-web");
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, "createElement.js"), chunk.code);

  const included = Object.entries(chunk.modules)
    .filter(([, module]) => module.renderedLength > 0)
    .map(([id]) => packageDirectory(id.split("?")[0]))
    .filter((directory) => directory !== undefined);
  const packages = [...new Set([root, ...included])].sort((a, b) =>
    readManifest(a).name.localeCompare(readManifest(b).name, "en"),
  );
  const notices = packages.map((directory) => {
    const { name, version, license } = readManifest(directory);
    const licenses = readdirSync(directory)
      .filter((file) => /^(LICENSE|COPYING|NOTICE)([.-].*)?$/i.test(file))
      .sort();
    if (!licenses.length && name === "@react-native/normalize-colors" && version === "0.74.89") {
      const source =
        "https://github.com/facebook/react-native/blob/a2066d730d933126bbf7055f4e47c575936e62f3/LICENSE";
      const text = readFileSync(
        new URL("./@runtime/normalize-colors-0.74.89.LICENSE.txt", import.meta.url),
        "utf8",
      );
      return `${name}@${version} (${license})\n${source}\n\n${text.trim()}`;
    }
    if (!licenses.length) {
      throw new Error(`Missing license notices for bundled ${name}@${version}`);
    }
    const texts = licenses.map((file) => readFileSync(join(directory, file), "utf8").trim());
    return `${name}@${version} (${license})\n\n${texts.join("\n\n")}`;
  });
  writeFileSync(
    join(directory, "THIRD-PARTY-NOTICES.txt"),
    [
      "Source entry: react-native-web/dist/exports/createElement/index.js",
      "Modification: scope newly created style sheets to RNBase UI while retaining adoption of the standard style sheet.",
      ...notices,
    ].join("\n\n") + "\n",
  );
}

function readManifest(directory: string): { name: string; version: string; license: string } {
  return JSON.parse(readFileSync(join(directory, "package.json"), "utf8"));
}

function packageDirectory(file: string): string | undefined {
  if (!isAbsolute(file)) {
    return undefined;
  }
  let directory = dirname(file);
  while (directory.includes("node_modules")) {
    if (existsSync(join(directory, "package.json")) && readManifest(directory).name) {
      return directory;
    }
    directory = dirname(directory);
  }
  return undefined;
}

import assert from "node:assert/strict";
import { mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { command } from "#packed-consumer";

const workspace = fileURLToPath(new URL("../../../../../../", import.meta.url));
const upstream = "repos/com/github/mui/base-ui";
const pinnedConfig = [
  "tsconfig.base.json",
  "packages/react/tsconfig.json",
  "packages/react/tsconfig.build.json",
  "packages/react/tsconfig.api-extractor.json",
  "packages/react/api-extractor.json",
  "packages/react/src/global.d.ts",
];

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(file, "utf8"));
}

function writeJson(file: string, value: unknown) {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function toolBin(tools: string, name: string, commandName: string) {
  const require = createRequire(join(tools, "package.json"));
  const manifest = require.resolve(`${name}/package.json`);
  const binary = readJson<{ bin: Record<string, string> }>(manifest).bin[commandName];
  assert.ok(binary, `Missing ${commandName} binary in ${name}`);
  return join(dirname(manifest), binary);
}

export function pinnedUpstream() {
  const gitlink = command("git", ["ls-files", "--stage", "--", upstream], workspace);
  const revision = /^160000 ([a-f0-9]+) 0\t/.exec(gitlink)?.[1];
  assert.ok(revision, "Base UI gitlink is present");
  return { source: join(workspace, upstream), revision };
}

function preparePinnedTools(scratch: string) {
  const { source, revision } = pinnedUpstream();
  const root = join(scratch, "upstream-type-tools");
  mkdirSync(root);
  const files = command("git", ["ls-tree", "-r", "--name-only", revision], source)
    .trim()
    .split("\n")
    .filter((file) =>
      /(?:^|\/)package\.json$|^patches\/|^pnpm-(?:lock\.yaml|workspace\.yaml)$/.test(file),
    );
  const snapshot = join(scratch, "upstream-type-tools.tar");
  command("git", ["archive", "-o", snapshot, revision, ...files, ...pinnedConfig], source);
  command("tar", ["-xf", snapshot, "-C", root], root);
  command(
    "pnpm",
    [
      "--filter",
      "@base-ui/monorepo",
      "install",
      "--frozen-lockfile",
      "--ignore-scripts",
      "--prefer-offline",
    ],
    root,
  );
  return root;
}

function extract(archive: string, directory: string) {
  mkdirSync(directory, { recursive: true });
  command("tar", ["-xzf", archive, "--strip-components=1", "-C", directory], directory);
}

function archiveEntries(directory: string) {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(directory, join(entry.parentPath, entry.name)))
    .sort();
}

function verifyRepack(archive: string, repacked: string, original: string, unpacked: string) {
  if (readFileSync(archive).equals(readFileSync(repacked))) {
    return;
  }
  // npm and pnpm can encode the same package entries differently in the archive.
  extract(repacked, unpacked);
  const entries = archiveEntries(original);
  assert.deepEqual(archiveEntries(unpacked), entries);
  for (const entry of entries) {
    assert.ok(
      readFileSync(join(original, entry)).equals(readFileSync(join(unpacked, entry))),
      entry,
    );
  }
}

function verifyWithCodeInfra(
  scratch: string,
  tools: string,
  archives: { react: string; utils: string },
) {
  const stage = join(scratch, "code-infra-workspace");
  const temporary = join(scratch, "code-infra-temp");
  for (const name of ["react", "utils"] as const) {
    const packed = join(stage, name);
    extract(archives[name], packed);
    symlinkSync(
      join(workspace, `npm/@rnbase-ui/${name}/node_modules`),
      join(packed, "node_modules"),
      "junction",
    );
  }
  mkdirSync(temporary);
  writeJson(join(stage, "package.json"), { private: true });
  writeFileSync(
    join(stage, "pnpm-workspace.yaml"),
    "packages:\n  - react\n  - utils\nignoreScripts: true\n",
  );
  symlinkSync(join(tools, "node_modules"), join(stage, "node_modules"), "junction");

  const env = { ...process.env, TMPDIR: temporary, TMP: temporary, TEMP: temporary };
  const output = command(
    process.execPath,
    [toolBin(tools, "@mui/internal-code-infra", "code-infra"), "validate-built-types", "--keep"],
    stage,
    env,
  );
  const [result] = readdirSync(temporary).filter((name) =>
    name.startsWith("code-infra-built-types-"),
  );
  assert.ok(result, "code-infra retained its consumer workspace");
  for (const name of ["react", "utils"] as const) {
    verifyRepack(
      archives[name],
      join(temporary, result, `tarballs/rnbase-ui+${name}.tgz`),
      join(stage, name),
      join(scratch, `code-infra-repacked-${name}`),
    );
  }
  console.log(output.trim());
}

function verifyWithApiExtractor(scratch: string, tools: string, consumer: string) {
  const stage = join(scratch, "api-extractor");
  const project = join(stage, "packages/react");
  mkdirSync(join(project, "src"), { recursive: true });
  for (const file of pinnedConfig) {
    writeFileSync(join(stage, file), readFileSync(join(tools, file)));
  }
  symlinkSync(join(tools, "node_modules"), join(project, "node_modules"), "junction");

  const root = join(consumer, "node_modules/@rnbase-ui/react");
  const manifest = readJson<{
    name: string;
    version: string;
    type: string;
    exports: {
      ".": {
        import: { browser: { types: string }; node: { types: string } };
        require: { types: string };
      };
    };
  }>(join(root, "package.json"));
  const { name, version, type } = manifest;
  writeJson(join(project, "package.json"), { name, version, type });
  const entry = manifest.exports["."];
  const apiConfig = join(project, "api-extractor.json");
  const config = readJson<{ mainEntryPointFilePath: string }>(apiConfig);
  const typesConfig = join(project, "tsconfig.api-extractor.json");
  const tsconfig = readJson<{
    compilerOptions: { paths: Record<string, string[]> };
    files: string[];
  }>(typesConfig);
  for (const [mode, target] of Object.entries({
    browser: entry.import.browser.types,
    "Node import": entry.import.node.types,
    "Node require": entry.require.types,
  })) {
    const declarations = join(root, target);
    const modules = dirname(declarations);
    config.mainEntryPointFilePath = declarations;
    tsconfig.compilerOptions.paths = {
      "@base-ui/react": [declarations],
      "@base-ui/react/*": [join(modules, "*")],
      "@base-ui/utils/*": [join(modules, "@base-ui-utils/*")],
    };
    tsconfig.files = ["src/global.d.ts", declarations];
    writeJson(apiConfig, config);
    writeJson(typesConfig, tsconfig);
    const output = command(
      process.execPath,
      [toolBin(tools, "@microsoft/api-extractor", "api-extractor"), "run", "--config", apiConfig],
      project,
    );
    console.log(`Packed API Extractor (${mode}):\n${output.trim()}`);
  }
}

export function verifyUpstreamTypes(
  scratch: string,
  archives: { react: string; utils: string },
  webConsumer: string,
) {
  const tools = preparePinnedTools(scratch);
  verifyWithCodeInfra(scratch, tools, archives);
  verifyWithApiExtractor(scratch, tools, webConsumer);
}

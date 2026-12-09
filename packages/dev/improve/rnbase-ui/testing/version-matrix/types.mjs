import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  renameSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import {
  files,
  isTestSource,
  readManifest,
  upstream,
  upstreamReact,
  upstreamSource,
  upstreamPublicTypes,
  upstreamTypeSpecs,
} from "@-/dev.improve.rnbase-ui.testing.web";
import { linkPackedDependencies } from "#stage";

export function verifyTypes(directory, state, lane = "all") {
  if (!["all", "public", "colocated"].includes(lane)) throw new Error(`Unknown type lane: ${lane}`);
  const stage = mkdtempSync(join(directory, "declarations-"));
  const require = createRequire(join(directory, "package.json"));
  const typescript = dirname(require.resolve("typescript/package.json"));
  const compiler = readManifest(typescript);
  const moduleRoot = join(stage, "node_modules");
  mkdirSync(moduleRoot);
  const packageRoot = join(moduleRoot, "@rnbase-ui/react");
  const typesRoot = join(packageRoot, "dist/types");
  const source = join(typesRoot, "src");
  const publicSource = join(upstream, "test/public-types");
  const fixtures = join(stage, "public-types");

  for (const name of Object.keys(state.versions)) {
    if (name === "@rnbase-ui/react") continue;
    const link = join(moduleRoot, name);
    mkdirSync(dirname(link), { recursive: true });
    symlinkSync(join(directory, "node_modules", name), link, "junction");
  }
  const alias = join(moduleRoot, "@base-ui/react");
  mkdirSync(dirname(alias));
  symlinkSync(packageRoot, alias, "junction");
  mkdirSync(dirname(packageRoot), { recursive: true });

  const compile = (label, project, count) => {
    const config = join(stage, `tsconfig.${label}.json`);
    writeFileSync(config, JSON.stringify(project));
    execFileSync(
      process.execPath,
      [join(typescript, compiler.bin.tsc), "-p", config, "--pretty", "false"],
      { cwd: stage, stdio: "inherit" },
    );
    console.log(
      `TypeScript ${compiler.version}, React types ${state.versions["@types/react"]}: ${count} unchanged ${label} fixture files passed.`,
    );
  };

  if (lane !== "colocated") {
    symlinkSync(state.artifact, packageRoot, "junction");
    cpSync(publicSource, fixtures, {
      recursive: true,
      filter: (file) => file !== join(publicSource, "node_modules"),
    });
    compile(
      "public",
      {
        extends: join(fixtures, "tsconfig.json"),
        compilerOptions: { customConditions: ["browser"], rootDir: fixtures },
        include: upstreamPublicTypes.map((file) => join(fixtures, relative(publicSource, file))),
      },
      upstreamPublicTypes.length,
    );
    if (lane === "public") return;
    unlinkSync(packageRoot);
  }

  // Project the unchanged colocated specs beside declarations as upstream's
  // source-relative imports expect, keeping the installed dependency scope.
  cpSync(join(state.artifact, "dist/types"), typesRoot, { recursive: true });
  linkPackedDependencies(state.artifact, packageRoot);
  const manifest = readManifest(state.artifact);
  const web = join(typesRoot, "web");
  renameSync(web, source);
  symlinkSync(source, web, "junction");
  for (const file of files(upstreamSource, "**/*.{ts,tsx}").filter(isTestSource)) {
    if (!/\.test\.[jt]sx?$/.test(file)) cpSync(file, join(source, relative(upstreamSource, file)));
  }
  cpSync(join(upstreamReact, "test"), join(typesRoot, "test"), { recursive: true });
  writeFileSync(
    join(packageRoot, "package.json"),
    JSON.stringify({
      ...manifest,
      imports: { ...manifest.imports, "#test-utils": "./dist/types/test/index.ts" },
    }),
  );
  const utils = join(packageRoot, "node_modules/@rnbase-ui/utils/dist/types/web");
  compile(
    "colocated",
    {
      extends: join(upstreamReact, "tsconfig.test.json"),
      compilerOptions: {
        rootDir: typesRoot,
        composite: false,
        emitDeclarationOnly: false,
        noEmit: true,
        customConditions: ["browser"],
        paths: {
          "@base-ui/utils/platform": [join(utils, "platform/index.d.ts")],
          "@base-ui/utils/store": [join(utils, "store/index.d.ts")],
          "@base-ui/utils/*": [join(utils, "*.d.ts")],
        },
      },
      include: [
        ...upstreamTypeSpecs.map((file) => join(typesRoot, relative(upstreamReact, file))),
        join(source, "global.d.ts"),
        join(typesRoot, "test/addVitestMatchers.ts"),
      ],
      exclude: [],
    },
    upstreamTypeSpecs.length,
  );
}

import { cpSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { sourceFiles } from "#files";

const directory = "@base-ui-utils";

export function utilityEntries(upstream: string) {
  const { exports }: { exports: Record<string, string | null> } = JSON.parse(
    readFileSync(join(upstream, "package.json"), "utf8"),
  );
  const entries = new Map<string, string>();
  for (const file of sourceFiles(join(upstream, "src"))) {
    const path = relative(join(upstream, "src"), file).replaceAll(sep, "/");
    if (!path.includes("/") && path.endsWith(".ts")) {
      const module = path.slice(0, -3);
      if (exports["./*"] === "./src/*.ts") entries.set(`./${module}`, module);
    }
  }
  for (const [name, file] of Object.entries(exports)) {
    if (file && !name.includes("*")) {
      entries.set(name, file.replace(/^\.\/src\//, "").replace(/\.tsx?$/, ""));
    }
  }
  const references = new Map<string, string>();
  for (const [name, module] of entries) {
    references.set(module, name);
    if (module.endsWith("/index")) references.set(module.slice(0, -6), name);
  }
  return { entries, references };
}

export function prepareUtilities(dist: string, upstream: string) {
  const root = join(dist, directory);
  // The inspector is a DOM developer tool. Use the pinned DOM implementation on web
  // and keep the native store entry independent of both React DOM and the React package.
  cpSync(join(upstream, "src/store/StoreInspector.tsx"), join(root, "store/StoreInspector.tsx"));
  cpSync(
    new URL("./@runtime/StoreInspector.native.ts.txt", import.meta.url),
    join(root, "store/StoreInspector.native.ts"),
  );

  const testUtils = join(root, "testUtils.ts");
  const source = readFileSync(testUtils, "utf8");
  const browserProbe = "/jsdom/.test(window.navigator.userAgent)";
  if (!source.includes(browserProbe))
    throw new Error("The upstream testUtils browser probe changed");
  writeFileSync(
    testUtils,
    source.replace(browserProbe, 'typeof window !== "undefined" && ' + browserProbe),
  );
  return utilityEntries(upstream);
}

export function splitUtilities(react: string, utils: string) {
  for (const lane of ["web", "native", "web-cjs", "types/web", "types/native"]) {
    const destination = join(utils, lane);
    mkdirSync(dirname(destination), { recursive: true });
    renameSync(join(react, lane, directory), destination);
  }
  // Metro selects the native inspector. Omit the unevaluated browser module from this lane.
  rmSync(join(utils, "native/store/StoreInspector.js"));
  const types = join(utils, "types/native");
  for (const module of [
    "addEventListener",
    "isHTMLElement",
    "nativeHostTypes",
    "owner",
    "shadowDom",
  ]) {
    cpSync(
      new URL(`./@runtime/native-utils-types/${module}.txt`, import.meta.url),
      join(types, `${module}.d.ts`),
    );
  }
  // Keep the existing generated signatures and resolve their host ref locally in this package.
  for (const module of [
    "fastHooks",
    "getDefaultFormSubmitter",
    "isElementDisabled",
    "isMouseWithinBounds",
    "store/StoreInspector",
    "useScrollLock",
  ]) {
    const output = join(types, `${module}.d.ts`);
    const target = module.startsWith("store/") ? "../nativeHostTypes.js" : "./nativeHostTypes.js";
    const declaration = readFileSync(output, "utf8");
    writeFileSync(output, declaration.replace(/(?:\.\.\/)+rn-host\.native\.js/, target));
  }
  const frames = join(types, "useAnimationFrame.native.d.ts");
  const frameTypes = readFileSync(frames, "utf8");
  writeFileSync(frames, `type FrameRequestCallback = (time: number) => void;\n${frameTypes}`);
}

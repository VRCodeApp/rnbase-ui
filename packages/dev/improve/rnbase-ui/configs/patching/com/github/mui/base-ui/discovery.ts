import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Patch } from "#patch";
import { nativeRules } from "#general";

const patchNamePrefix =
  JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).name + ".files.";
const patchRoot = fileURLToPath(new URL("./files/", import.meta.url));

export function generalNativePatch(file: string) {
  const matches = nativeRules.filter((rule) => rule.matches.test(file));
  if (matches.length > 1) throw new Error(`Multiple general native rules match ${file}`);
  return matches[0] && fileURLToPath(matches[0].patch);
}
export function patchFiles() {
  const paths = new Map<string, string>();
  for (const [folder, prefix] of [
    ["react", ""],
    ["utils", "@base-ui-utils/"],
  ] as const) {
    const root = join(patchRoot, "packages", folder, "src");
    function visit(directory: string) {
      const definition = join(directory, "+.ts");
      if (existsSync(definition) || existsSync(join(directory, "package.json"))) {
        if (!existsSync(definition)) throw new Error(`Missing patch entrypoint: ${definition}`);
        const file = prefix + relative(root, directory).split(sep).join("/");
        const manifest = JSON.parse(readFileSync(join(directory, "package.json"), "utf8"));
        const path = relative(patchRoot, directory).split(sep).join(".").toLowerCase();
        if (
          manifest.private !== true ||
          manifest.name !== patchNamePrefix + path ||
          manifest.exports?.["."] !== "./+.ts"
        ) {
          throw new Error(`Invalid private patch package for ${file}`);
        }
        paths.set(file, definition);
        return;
      }
      for (const entry of readdirSync(directory, { withFileTypes: true })) {
        if (entry.isDirectory() && entry.name !== "node_modules")
          visit(join(directory, entry.name));
      }
    }
    visit(root);
  }
  return paths;
}
export async function discoverPatches() {
  const patches = new Map<string, { path: string; patch: Patch }>();
  for (const [file, path] of patchFiles()) {
    const { default: patch } = (await import(pathToFileURL(path).href)) as { default: Patch };
    if (
      !/\.tsx?$/.test(file) ||
      !patch ||
      (patch.create && (patch.native || patch.nativeDeclaration || patch.shared)) ||
      (patch.nativeExtension && !patch.native) ||
      (!patch.native &&
        !patch.shared &&
        !patch.create &&
        !patch.nativeDeclaration &&
        !patch.nativeRuntime)
    ) {
      throw new Error(`Invalid patch at ${path}`);
    }
    patches.set(file, { path, patch });
  }
  return patches;
}

export async function preparePatches(directory: string) {
  const nativeRuntime: Record<string, string> = {};
  const utilityDeclarations: Record<string, string> = {};
  const createdDeclarations: string[] = [];
  const general: Record<string, string> = {};
  const native: Record<string, string> = {};
  const preserveHostImports: string[] = [];
  const shared: Record<string, string> = {};
  const files = await discoverPatches();
  for (const entry of readdirSync(directory, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = relative(directory, join(entry.parentPath, entry.name)).split(sep).join("/");
    const rule = generalNativePatch(file);
    const definition = files.get(file);
    if (!rule && !definition?.patch.native) continue;
    const variant = file.replace(
      /(\.tsx?)$/,
      (_, ext: string) => ".native" + (definition?.patch.nativeExtension ?? ext),
    );
    cpSync(join(directory, file), join(directory, variant), { errorOnExist: true, force: false });
    if (rule) general[variant] = rule;
    if (definition?.patch.native) native[variant] = definition.path;
  }
  for (const [file, { path, patch }] of files) {
    if (patch.nativeDeclaration || file.endsWith(".d.ts")) {
      if (!file.startsWith("@base-ui-utils/") || (file.endsWith(".d.ts") && !patch.create)) {
        throw new Error(`Unsupported declaration patch target: ${file}`);
      }
      const declaration = file.slice("@base-ui-utils/".length).replace(/(?<!\.d)\.tsx?$/, ".d.ts");
      utilityDeclarations[declaration] = path;
      if (patch.create) {
        if (!patch.create.reason.trim() || !patch.create.source.trim())
          throw new Error(`Missing rationale or source for ${file}`);
        createdDeclarations.push(declaration);
        continue;
      }
    }
    if (patch.nativeRuntime) nativeRuntime[file.replace(/\.tsx?$/, ".js")] = path;
    if (patch.preserveHostImports) preserveHostImports.push(file);
    const original = join(directory, file);
    if (patch.create) {
      if (existsSync(original) || !patch.create.reason.trim() || !patch.create.source.trim())
        throw new Error(
          `Cannot create ${file}: existing module or missing native implementation rationale`,
        );
      mkdirSync(dirname(original), { recursive: true });
      // JSSG traverses existing syntax trees. Its create rule replaces this staging-only seed.
      writeFileSync(original, "// Pending generated module\n", { flag: "wx" });
      native[file] = path;
    } else if (!existsSync(original)) {
      throw new Error(`Upstream patch target is missing: ${file}`);
    }
    if (patch.shared) shared[file] = path;
  }
  return {
    nativeRuntime,
    general,
    native,
    shared,
    preserveHostImports,
    utilityDeclarations,
    createdDeclarations,
  };
}

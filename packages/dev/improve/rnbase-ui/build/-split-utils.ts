import { mkdirSync, readFileSync, renameSync, rmSync } from "node:fs";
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

export function splitUtilities(react: string, utils: string) {
  for (const lane of ["web", "native", "web-cjs", "types/web", "types/native"]) {
    const destination = join(utils, lane);
    mkdirSync(dirname(destination), { recursive: true });
    renameSync(join(react, lane, directory), destination);
  }
  // Metro selects the native inspector. Omit the unevaluated browser module from this lane.
  rmSync(join(utils, "native/store/StoreInspector.js"));
}

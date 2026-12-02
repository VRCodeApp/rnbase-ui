import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { compile } from "#compile";
import { sourceFiles } from "#files";
import { utilityEntries } from "#split-utils";
import { fileURLToPath } from "node:url";

const upstreamUtils = fileURLToPath(
  new URL("../../../../../repos/com/github/mui/base-ui/packages/utils", import.meta.url),
);

export function compileWebVariant(
  artifact: string,
  variant: string,
  transform: (source: string, filename: string) => string | undefined,
) {
  const original = join(artifact, "dist");
  const packedWeb = join(original, "web");
  const dist = join(variant, "dist");
  cpSync(join(artifact, "package.json"), join(variant, "package.json"));
  cpSync(original, dist, {
    recursive: true,
    filter: (file) =>
      !/^(?:(?:types\/)?web(?:-cjs|-node)?|(?:types\/)?native)(?:\/|$)/.test(
        relative(original, file).replaceAll("\\", "/"),
      ),
  });
  const transformed = [];
  for (const filename of sourceFiles(dist)) {
    if (filename.endsWith(".d.ts")) continue;
    const module = relative(dist, filename).replace(/\.[jt]sx?$/, ".js");
    if (!existsSync(join(packedWeb, module))) continue;
    const result = transform(readFileSync(filename, "utf8"), filename);
    if (result === undefined) continue;
    writeFileSync(filename, result);
    transformed.push(module);
  }
  compile(dist, ["web"], utilityEntries(upstreamUtils).references);
  for (const lane of ["web", "types/web"]) {
    rmSync(join(dist, lane, "@base-ui-utils"), { recursive: true, force: true });
  }
  for (const dependency of ["@react-native-web", "@floating-ui"]) {
    cpSync(join(packedWeb, dependency), join(dist, "web", dependency), { recursive: true });
  }
  cpSync(join(original, "types/web/@floating-ui"), join(dist, "types/web/@floating-ui"), {
    recursive: true,
  });
  return transformed;
}

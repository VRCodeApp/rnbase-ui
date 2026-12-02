import type { Transform } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";
import type { Patch } from "@-/dev.improve.rnbase-ui.configs.patching.com.github.mui.base-ui";

const transform: Transform<TSX> = async (source, { params, targetDir }) => {
  const directory = (params.dist ?? targetDir).replaceAll("\\", "/").replace(/\/$/, "");
  const file = source
    .filename()
    .replaceAll("\\", "/")
    .replace(directory + "/", "")
    .replace(/^\.\//, "");
  const { default: plan } = await import(params.registry);
  const registry: Record<string, string> = plan[params.mode ?? "native"];
  if (!Object.hasOwn(registry, file)) return null;
  const { default: patch }: { default: Patch } = await import(registry[file]);
  if (patch.create) return patch.create.source;
  const apply =
    params.mode === "utilityDeclarations"
      ? patch.nativeDeclaration
      : params.mode === "nativeRuntime"
        ? patch.nativeRuntime
        : patch.native;
  if (!apply) throw new Error(`Missing ${params.mode} patch for ${file}`);
  return apply(source.root(), file) ?? null;
};
export default transform;

import { definePatch, editStatements, type Node } from "#patch";

function replaceLookup(root: Node, anchor: string, replacement: string) {
  const comment = root
    .children()
    .find((node) => node.is("comment") && node.text().includes("controls exposed by"));
  if (!comment) throw new Error("Missing the upstream default form submitter documentation");
  return editStatements(root, (module) => {
    module.replace(anchor, replacement);
  }).replace(comment.text(), "");
}

export default definePatch({
  nativeRuntime(root) {
    return replaceLookup(
      root,
      "export function getDefaultFormSubmitter",
      `const defaultSubmitterLookups = new WeakMap();

export function registerNativeDefaultFormSubmitter(form, lookup) {
  const registration = { lookup };
  defaultSubmitterLookups.set(form, registration);
  return () => {
    if (defaultSubmitterLookups.get(form) === registration) {
      defaultSubmitterLookups.delete(form);
    }
  };
}

export function getDefaultFormSubmitter(form) {
  return defaultSubmitterLookups.get(form)?.lookup() ?? null;
}`,
    );
  },
  nativeDeclaration(root) {
    return replaceLookup(
      root,
      "export declare function getDefaultFormSubmitter",
      `/** Returns the first registered submitter of a mounted native Form, including a disabled first button. */
export declare function getDefaultFormSubmitter(form: NativeHostRef<"div"> | null): DefaultFormSubmitter | null;

/** @internal Registers the mounted native Form's current default-submit lookup. */
export declare function registerNativeDefaultFormSubmitter(
  form: NativeHostRef<"div">,
  lookup: () => DefaultFormSubmitter | null,
): () => void;`,
    );
  },
});

import type { Node } from "#patch";
import type { Edit } from "@codemod.com/jssg-types/main";
const swipeDismissFile = "utils/useSwipeDismiss.ts";
const pointerCaptureGuard = "tryPointerCapture";
function relativeImport(file: string, target: string) {
  const from = file.split("/").slice(0, -1);
  const to = target.split("/");
  while (from.length && to.length && from[0] === to[0]) {
    from.shift();
    to.shift();
  }
  const relative = "../".repeat(from.length) + to.join("/");
  return relative.startsWith(".") ? relative : `./${relative}`;
}

export function patchPointerCapture(
  root: Node,
  file: string,
  edits: Edit[],
  calls: readonly string[],
  uniqueName: (name: string) => string,
) {
  function drift(expected: string): never {
    throw new Error(`Pointer capture patch drift in ${file}: expected ${expected}`);
  }

  const rawCalls: Node[] = [];
  for (const call of calls) {
    const matches = root.findAll({
      rule: { pattern: { context: call, selector: "call_expression", strictness: "cst" } },
    });
    const [match] = matches;
    if (matches.length !== 1) drift(`one call to ${call}`);
    const parent = match.parent();
    if (parent?.is("expression_statement")) {
      rawCalls.push(match);
    } else if (
      !parent?.is("arrow_function") ||
      !parent
        .parent()
        ?.parent()
        ?.matches({
          rule: { pattern: `$GUARD(() => ${call})` },
          constraints: { GUARD: { regex: `^${pointerCaptureGuard}(_[0-9]+)?$` } },
        })
    ) {
      drift(`a standalone or guarded call to ${call}`);
    }
  }
  if (rawCalls.length === 0) return;
  if (rawCalls.length !== calls.length) drift("all pointer capture calls in their original form");

  const guard = uniqueName(pointerCaptureGuard);
  for (const call of rawCalls) {
    edits.push(call.replace(`${guard}(() => ${call.text()})`));
  }
  const specifier = guard === pointerCaptureGuard ? guard : `${pointerCaptureGuard} as ${guard}`;
  return `import { ${specifier} } from "${relativeImport(file, swipeDismissFile.slice(0, -3))}";`;
}

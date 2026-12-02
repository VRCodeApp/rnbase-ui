import type { Edit, SgNode, Transform } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";
import { patchFocusRemoval } from "#focus-removal";
import { patchPopoverKeyboardFocus } from "#popover-keyboard-focus";
import { patchMenuTriggerRelease } from "#menu-trigger-release";
import { patchSelectTriggerFocus } from "#select-trigger-focus";

type Node = SgNode<TSX>;

const swipeDismissFile = "utils/useSwipeDismiss.ts";
const pointerCaptureGuard = "tryPointerCapture";
const pointerCaptureCalls: Record<string, readonly string[]> = {
  "toast/root/ToastRoot.tsx": ["element.setPointerCapture?.(event.pointerId)"],
  "slider/control/SliderControl.tsx": [
    "control.setPointerCapture(event.nativeEvent.pointerId)",
    "controlRef.current?.releasePointerCapture(nativeEvent.pointerId)",
  ],
  "scroll-area/root/ScrollAreaRoot.tsx": [
    "thumb?.setPointerCapture(event.pointerId)",
    "thumb.releasePointerCapture(event.pointerId)",
  ],
};

function patchPointerCapture(
  root: Node,
  file: string,
  edits: Edit[],
  uniqueName: (name: string) => string,
) {
  function drift(expected: string): never {
    throw new Error(`Pointer capture patch drift in ${file}: expected ${expected}`);
  }

  if (file === swipeDismissFile) {
    const findFunction = (name: string) =>
      root.find({
        rule: { kind: "function_declaration", has: { field: "name", regex: `^${name}$` } },
      });
    const upstream = findFunction("safelyChangePointerCapture");
    const extracted = findFunction(pointerCaptureGuard);
    const upstreamCall = "pointerCaptureMethod.call(element, pointerId)";
    const callbackCall = "changePointerCapture()";
    const wrappedCall = `${pointerCaptureGuard}(() => ${upstreamCall})`;
    function findGuard(fn: Node | null, call: string) {
      return fn?.find({
        rule: {
          pattern: {
            context: `try {
        ${call};
      } catch (error) {
        if (error && typeof error === 'object' && 'name' in error && error.name === 'NotFoundError') {
          return;
        }
        throw error;
      }`,
            selector: "try_statement",
            strictness: "cst",
          },
        },
      });
    }

    if (
      extracted &&
      findGuard(extracted, callbackCall) &&
      upstream?.find({ rule: { pattern: wrappedCall } })
    ) {
      return;
    }

    const guard = findGuard(upstream, upstreamCall);
    const call = guard?.find({ rule: { pattern: upstreamCall } });
    if (!upstream || !guard || !call || extracted) {
      drift("the upstream safelyChangePointerCapture guard for NotFoundError");
    }

    // Share the pinned upstream try/catch and keep its original method lookup and binding.
    const callbackGuard = guard.commitEdits([call.replace(callbackCall)]);
    const start = upstream.range().start.index;
    edits.push({
      startPos: start,
      endPos: start,
      insertedText: `export function ${pointerCaptureGuard}(changePointerCapture: () => void) {\n  ${callbackGuard}\n}\n\n`,
    });
    edits.push(guard.replace(`${wrappedCall};`));
    return;
  }

  const calls = pointerCaptureCalls[file];
  if (!calls) return;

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

function patchValueChanged(root: Node, file: string, edits: Edit[]) {
  if (file !== "internals/useValueChanged.ts") return;

  const [hook, duplicate] = root.findAll({
    rule: { kind: "function_declaration", has: { field: "name", regex: "^useValueChanged$" } },
  });
  const body = hook?.field("body");
  const first = body?.children().find((node) => node.isNamed() && !node.is("comment"));
  const effect = body?.find({
    rule: {
      pattern: `useIsoLayoutEffect(() => {
        if (valueRef.current !== value) {
          onChangeCallback(valueRef.current);
        }
        valueRef.current = value;
      }, [value, onChangeCallback])`,
    },
  });
  if (duplicate || !first || !effect) {
    throw new Error(
      `Value change patch drift in ${file}: expected the signed-zero tracking effect`,
    );
  }
  if (first.matches({ rule: { pattern: "'use no memo';" } })) return;

  const start = first.range().start.index;
  edits.push({
    startPos: start,
    endPos: start,
    insertedText:
      "// React Compiler's !== cache check treats 0 and -0 as the same effect dependency.\n  'use no memo';\n\n  ",
  });
}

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

function moduleTarget(source: string, reactExports: Record<string, string>) {
  if (source.startsWith("@base-ui/utils/")) {
    return `@base-ui-utils/${source.slice("@base-ui/utils/".length)}`;
  }
  if (source === "@base-ui/react" || source.startsWith("@base-ui/react/")) {
    const target = reactExports[source.replace("@base-ui/react", ".")];
    if (!target) {
      throw new Error(`Unmapped Base UI export: ${source}`);
    }
    return target.replace(/^\.\/src\//, "").replace(/\.tsx?$/, "");
  }
  switch (source) {
    case "react-dom":
      return "rn-react-dom";
    case "#formatErrorMessage":
      return "@base-ui-utils/formatErrorMessage";
    case "#prehydration/slider/thumb":
      return "slider/thumb/prehydrationScript.min";
    case "#prehydration/tabs/indicator":
      return "tabs/indicator/prehydrationScript.min";
    default:
      return undefined;
  }
}

function aliasInsertionPoint(root: Node) {
  // Imports can follow a directive such as 'use client'. Keep both before the aliases.
  let position = 0;
  for (const statement of root.children()) {
    if (statement.kind() === "comment") {
      continue;
    }
    if (
      statement.kind() !== "hash_bang_line" &&
      statement.kind() !== "import_statement" &&
      (statement.kind() !== "expression_statement" || statement.children()[0]?.kind() !== "string")
    ) {
      break;
    }
    position = statement.range().end.index;
  }
  return position;
}

const transform: Transform<TSX> = async (source, { params, targetDir, language }) => {
  const filename = source.filename().replaceAll("\\", "/");
  const dist = (params.dist ?? targetDir).replaceAll("\\", "/").replace(/\/$/, "");
  const file = filename.startsWith(`${dist}/`)
    ? filename.slice(dist.length + 1)
    : filename.replace(/^\.\//, "");
  const root = source.root();
  const edits: Edit[] = [];
  const imports: string[] = [];
  const aliases = new Map<string, string>();
  const usedNames = new Set(root.findAll({ rule: { kind: "identifier" } }).map((id) => id.text()));
  const reactExports: Record<string, string> = JSON.parse(
    decodeURIComponent(params.reactExports ?? "{}"),
  );

  for (const kind of ["import_statement", "export_statement"] as const) {
    for (const statement of root.findAll({ rule: { kind } })) {
      const specifier = statement.field("source");
      if (!specifier) {
        continue;
      }
      const target = moduleTarget(specifier.text().slice(1, -1), reactExports);
      if (target) {
        edits.push(specifier.replace(JSON.stringify(relativeImport(file, target))));
      }
    }
  }

  function uniqueName(base: string) {
    let name = base;
    for (let suffix = 2; usedNames.has(name); suffix += 1) {
      name = `${base}_${suffix}`;
    }
    usedNames.add(name);
    return name;
  }

  const host = uniqueName("host");
  // Host adapters create the platform's real elements and cannot import themselves.
  if (language.toLowerCase() === "tsx" && file !== "rn-host.tsx" && file !== "rn-host.native.tsx") {
    for (const kind of [
      "jsx_opening_element",
      "jsx_closing_element",
      "jsx_self_closing_element",
    ] as const) {
      for (const node of root.findAll({ rule: { kind } })) {
        const name = node.field("name");
        if (name?.kind() !== "identifier" || !/^[a-z][\w$-]*$/.test(name.text())) {
          continue;
        }
        const tag = name.text();
        let alias = aliases.get(tag);
        if (!alias) {
          alias = uniqueName(`RNHost_${tag.replaceAll("-", "_")}`);
          aliases.set(tag, alias);
        }
        edits.push(name.replace(alias));
      }
    }
  }

  let usesDynamicHost = false;
  let adaptsRender = false;
  if (file === "internals/useRenderElement.tsx") {
    const dynamicTag = root.find({
      rule: {
        kind: "call_expression",
        pattern: "React.createElement($TAG, props)",
        inside: {
          kind: "function_declaration",
          has: { field: "name", regex: "^renderTag$" },
          stopBy: "end",
        },
      },
    });
    const tag = dynamicTag?.getMatch("TAG");
    if (tag?.text() === "Tag") {
      usesDynamicHost = true;
      edits.push(tag.replace(`${host}(Tag)`));
    }
    const refGuard = root.find({
      rule: {
        kind: "binary_expression",
        pattern: "typeof document !== 'undefined'",
        inside: {
          kind: "function_declaration",
          has: { field: "name", regex: "^useRenderElementProps$" },
          stopBy: "end",
        },
      },
    });
    if (refGuard) {
      imports.push("canAttachRefs");
      edits.push(refGuard.replace("canAttachRefs"));
    }
    for (const statement of root.findAll({
      rule: {
        kind: "return_statement",
        any: [
          { pattern: "return render(props, state);" },
          { pattern: "return React.cloneElement(render, mergedProps);" },
        ],
        inside: {
          kind: "function_declaration",
          has: { field: "name", regex: "^evaluateRenderProp$" },
          stopBy: "end",
        },
      },
    })) {
      const element = statement.children().find((child) => child.kind() === "call_expression");
      if (element) {
        adaptsRender = true;
        edits.push(element.replace(`adaptHostRender(${element.text()})`));
      }
    }
  }

  if (file === "internals/useRenderElement.tsx" || file === "merge-props/mergeProps.ts") {
    const mergeStyleCalls = root.findAll({
      rule: {
        kind: "call_expression",
        any: [
          { pattern: "mergeObjects(outProps.style, style)" },
          {
            pattern:
              "mergeObjects(mergedProps.style as React.CSSProperties | undefined, externalPropValue as React.CSSProperties | undefined)",
          },
        ],
      },
    });
    for (const call of mergeStyleCalls) {
      const args = call.field("arguments");
      if (!args) {
        throw new Error(`Could not read the style merge arguments in ${file}`);
      }
      edits.push(call.replace(`mergeHostStyles${args.text()}`));
    }
    if (mergeStyleCalls.length) {
      imports.push("mergeHostStyles");
    }
  }

  const declarations = [];
  patchPopoverKeyboardFocus(root, file, edits);
  patchValueChanged(root, file, edits);
  patchFocusRemoval(root, file, edits);
  patchMenuTriggerRelease(root, file, edits);
  const selectTriggerImport = patchSelectTriggerFocus(root, file, edits, uniqueName);
  if (selectTriggerImport) {
    declarations.push(selectTriggerImport);
  }
  const pointerCaptureImport = patchPointerCapture(root, file, edits, uniqueName);
  if (pointerCaptureImport) {
    declarations.push(pointerCaptureImport);
  }
  if (usesDynamicHost || aliases.size || adaptsRender) {
    const hostImports: string[] = [];
    if (usesDynamicHost || aliases.size) {
      hostImports.push(host === "host" ? "host" : `host as ${host}`);
    }
    if (adaptsRender) {
      hostImports.push("adaptHostRender");
    }
    declarations.push(
      `import { ${hostImports.join(", ")} } from "${relativeImport(file, "rn-host")}";`,
    );
  }
  if (imports.length) {
    declarations.push(
      `import { ${imports.join(", ")} } from "${relativeImport(file, "rn-platform")}";`,
    );
  }
  for (const [tag, alias] of aliases) {
    declarations.push(`const ${alias} = ${host}(${JSON.stringify(tag)});`);
  }
  if (declarations.length) {
    const position = aliasInsertionPoint(root);
    edits.push({
      startPos: position,
      endPos: position,
      insertedText: `\n${declarations.join("\n")}\n`,
    });
  }
  return edits.length ? root.commitEdits(edits) : null;
};

export default transform;

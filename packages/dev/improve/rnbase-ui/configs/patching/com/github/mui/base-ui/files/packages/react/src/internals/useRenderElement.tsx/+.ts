import { definePatch } from "#patch";

export default definePatch({
  // The native host receives platform props when invoking a user render callback.
  // Apply this to the native emission so the shared renderer and its web output keep their single upstream identity.
  nativeRuntime(root) {
    const matches = root.findAll({
      rule: {
        kind: "call_expression",
        pattern: "render($PROPS, $STATE)",
        inside: {
          kind: "function_declaration",
          has: { field: "name", pattern: "evaluateRenderProp" },
          stopBy: "end",
        },
      },
    });
    const namespaceImports = root.findAll({
      rule: { kind: "import_statement", pattern: "import * as React from 'react';" },
    });
    const output = root.find({
      rule: {
        pattern: "const outProps = useRenderElementProps(componentProps, params, renderProp);",
      },
    });
    const [reactImport] = namespaceImports;
    if (matches.length !== 1 || namespaceImports.length !== 1 || !output)
      throw new Error(
        "Expected the native renderer import and one render callback in evaluateRenderProp",
      );
    const props = matches[0].getMatch("PROPS")!;
    const start = reactImport.range().start.index;
    return root.commitEdits([
      {
        startPos: start,
        endPos: start,
        insertedText: `import { prepareHostRenderProps } from "../rn-host";
import { useNativeInitialFocusRef } from "../utils/popups/focus/NativeOverlayFocusContext.native";\n`,
      },
      {
        startPos: output.range().end.index,
        endPos: output.range().end.index,
        insertedText: `
  const focusRef = useNativeInitialFocusRef(element, outProps);
  const nativeRef = useMergedRefs(outProps.ref, focusRef);
  if (focusRef && params.enabled !== false) outProps.ref = nativeRef;`,
      },
      props.replace(`prepareHostRenderProps(element, ${props.text()})`),
    ]);
  },
  shared(root, file, context) {
    const { edits, imports, host } = context;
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
      context.usesDynamicHost = true;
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
        context.adaptsRender = true;
        edits.push(element.replace(`adaptHostRender(${element.text()})`));
      }
    }
  },
});

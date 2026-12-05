import { requireNode } from "#patch";
import type { Edit, NamedKinds, SgNode } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";
import { propertyName } from "#property-name";
type Node = SgNode<TSX>;

export function createOverlaysEdits(root: Node, file: string) {
  const edits: Edit[] = [];
  function findOne(nodes: Node[], description: string) {
    if (nodes.length !== 1) {
      throw new Error(
        "Native overlay patch drift in " +
          file +
          ": expected one " +
          description +
          ", found " +
          nodes.length,
      );
    }
    return nodes[0];
  }

  function one(pattern: string) {
    return findOne(root.findAll({ rule: { pattern } }), pattern);
  }

  function replace(pattern: string, text: string) {
    edits.push(one(pattern).replace(text));
  }

  function findKind(
    kind: NamedKinds<TSX>,
    predicate: (node: Node) => boolean,
    description: string,
  ) {
    return findOne(root.findAll({ rule: { kind } }).filter(predicate), description);
  }

  function value(name: string) {
    return findKind(
      "variable_declarator",
      (node) => node.field("name")?.text() === name,
      name,
    ).field("value");
  }

  function addDrawerVisualStateFields(name: string) {
    const body = findKind(
      "interface_declaration",
      (node) => node.field("name")?.text() === name,
      name,
    ).field("body");
    const start = requireNode(body, "body").range().start.index + 1;
    edits.push({
      startPos: start,
      endPos: start,
      insertedText:
        "\n  /** Current progress toward dismissal, from 0 to 1. */\n  swipeProgress: number;" +
        "\n  /** Measured height of the frontmost drawer during swipe progress. */\n  frontmostHeight: number;",
    });
  }

  function importFrom(from: string) {
    return findKind(
      "import_statement",
      (node) => node.field("source")?.text().slice(1, -1) === from,
      "import from " + from,
    );
  }

  function removeImport(from: string) {
    edits.push(importFrom(from).replace(""));
  }

  function addAfter(node: Node, insertedText: string) {
    const startPos = node.range().end.index;
    edits.push({ startPos, endPos: startPos, insertedText });
  }

  function addParameter(node: Node, parameter: string) {
    const last = node
      .field("parameters")
      ?.children()
      .filter((child) => child.is("required_parameter") || child.is("optional_parameter"))
      .at(-1);
    if (!last) {
      throw new Error("Native overlay patch drift in " + file + ": missing last parameter");
    }
    addAfter(last, ",\n    " + parameter);
  }

  function pair(key: string, value: string) {
    return findKind(
      "pair",
      (node) =>
        propertyName(requireNode(node.field("key"), "key")) === key &&
        requireNode(node.field("value"), "value").matches({ rule: { pattern: value } }),
      `property ${key} with value ${value}`,
    );
  }

  function callOptions(name: string) {
    const options = requireNode(
      requireNode(value(name), "value(name)").field("arguments"),
      "arguments",
    )
      .children()
      .find((node) => node.is("object"));
    if (!options) {
      throw new Error("Native overlay patch drift in " + file + ": missing options for " + name);
    }
    return options;
  }
  return {
    edits,
    findOne,
    one,
    replace,
    findKind,
    value,
    addDrawerVisualStateFields,
    importFrom,
    removeImport,
    addAfter,
    addParameter,
    pair,
    callOptions,
  };
}

export function addNativePopupEnter(
  { addAfter, edits, findKind, importFrom, replace }: ReturnType<typeof createOverlaysEdits>,
  emptyPropsInterface?: string,
) {
  edits.push(
    importFrom("../../internals/useOpenChangeComplete").replace(
      "import { useNativePopupEnter, type NativeAnimation } from '../../internals/useNativeAnimation.native';",
    ),
  );
  const spread = findKind(
    "rest_pattern",
    (node) => node.text() === "...elementProps",
    "popup props rest pattern",
  );
  edits.push(spread.replace("onEnter,\n    ...elementProps"));
  replace(
    "useOpenChangeComplete($OPTIONS);",
    "useNativePopupEnter(open, store.context.popupRef, onEnter, () => store.context.onOpenChangeComplete?.(true));",
  );
  const onEnterProp = `
  /**
   * Runs a native entry animation and calls complete when it finishes.
   * A different function restarts an unfinished entry. Return a cleanup to
   * stop the animation if the popup closes or its entry is replaced.
   */
  onEnter?: NativeAnimation | undefined`;
  if (emptyPropsInterface) {
    const props = findKind(
      "interface_declaration",
      (node) => node.field("name")?.text() === emptyPropsInterface,
      emptyPropsInterface,
    );
    const body = requireNode(props.field("body"), "popup props body");
    const start = body.range().start.index + 1;
    edits.push({ startPos: start, endPos: start, insertedText: `${onEnterProp};\n` });
    return;
  }
  addAfter(
    findKind(
      "property_signature",
      (node) => node.field("name")?.text() === "finalFocus",
      "popup finalFocus",
    ),
    `;${onEnterProp}`,
  );
}

export function addNativePopupRemovalFocus(
  { addAfter, edits, findKind, importFrom, one }: ReturnType<typeof createOverlaysEdits>,
  storeHook: "useDialogRootContext" | "usePopoverRootContext",
) {
  addAfter(
    importFrom("../../utils/popups/focus/FloatingFocusManager"),
    "\nimport { useRestoreNativePopupFocusOnRemoval } from '../../utils/popups/focus/FloatingFocusManager.native';",
  );
  const popover = storeHook === "usePopoverRootContext";
  const handlers = popover
    ? "restoreAfterRemoval, recoverHiddenPress, cancelHiddenPress"
    : "restoreAfterRemoval";
  addAfter(
    one("const store = " + storeHook + "();"),
    `\n  const { ${handlers} } = useRestoreNativePopupFocusOnRemoval(store, ${popover});`,
  );
  const keyDown = findKind(
    "method_definition",
    (node) => node.field("name")?.text() === "onKeyDown",
    "popup key-down handler",
  );
  const start = keyDown.range().start.index;
  edits.push({
    startPos: start,
    endPos: start,
    insertedText:
      "onPointerDown: restoreAfterRemoval,\n        onTouchStart: restoreAfterRemoval,\n        " +
      (popover
        ? "onPointerUp: recoverHiddenPress,\n        onPointerCancel: cancelHiddenPress,\n        "
        : ""),
  });
}

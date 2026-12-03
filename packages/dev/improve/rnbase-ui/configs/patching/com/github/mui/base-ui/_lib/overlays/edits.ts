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

export function addNativePopupEnter({
  addAfter,
  edits,
  findKind,
  importFrom,
  replace,
}: ReturnType<typeof createOverlaysEdits>) {
  addAfter(
    importFrom("../../internals/useOpenChangeComplete"),
    "\nimport { useStableCallback } from '@base-ui/utils/useStableCallback';",
  );
  addAfter(
    importFrom("../../utils/popups/popupStoreUtils"),
    `

type NativePopupEnter = (complete: () => void) => void | (() => void);

function useNativePopupEnter(
  open: boolean,
  ref: React.RefObject<HTMLElement | null>,
  enter: NativePopupEnter | undefined,
  onComplete: () => void,
) {
  const completed = React.useRef(false);
  const complete = useStableCallback(() => {
    if (open && !completed.current) {
      completed.current = true;
      onComplete();
    }
  });

  useOpenChangeComplete({ enabled: enter == null, open, ref, onComplete: complete });

  React.useLayoutEffect(() => {
    if (!open) {
      completed.current = false;
      return undefined;
    }
    if (!enter || completed.current) {
      return undefined;
    }

    let active = true;
    const stop = enter(() => {
      if (active) complete();
    });
    return () => {
      active = false;
      if (!completed.current) stop?.();
    };
  }, [complete, enter, open]);
}
`,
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
  addAfter(
    findKind(
      "property_signature",
      (node) => node.field("name")?.text() === "finalFocus",
      "popup finalFocus",
    ),
    `;
  /**
   * Runs a native entry animation and calls complete when it finishes.
   * A different function restarts an unfinished entry. Return a cleanup to
   * stop the animation if the popup closes or its entry is replaced.
   */
  onEnter?: NativePopupEnter | undefined`,
  );
}

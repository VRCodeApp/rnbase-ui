const ts = require("typescript-js");
const { arrayLiteralOf, callName, findAll } = require("#upstream");

const pathPrefix = "utils/popups/";
// The generated fixture is one level below the selection files.
const nativeModule = (path) => `../../../../../../../npm/@rnbase-ui/react/dist/native/${path}`;
const popupModule = (path) => nativeModule(`${pathPrefix}${path}`);

function replace(node, text) {
  return [node.getStart(), node.getEnd(), text];
}

function editHostInputs(source) {
  return findAll(
    source,
    (node) => ts.isCallExpression(node) && callName(node.expression) === "document.createElement",
  ).map((node) => replace(node, "{}"));
}

function storeEdits(source) {
  const connectedButton = source.statements.find(
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === "createConnectedButton",
  );
  if (!connectedButton) throw new Error("Review the connected trigger fixture in store.test.ts");
  const hostInputs = editHostInputs(source).filter(
    (edit) => edit[0] >= connectedButton.end || edit[1] <= connectedButton.pos,
  );
  const eventInputs = findAll(source, ts.isNewExpression).flatMap((node) => {
    const name = callName(node.expression);
    if (name === "DOMRect") {
      return [replace(node, "({ x: 0, y: 0, width: 0, height: 0 })")];
    }
    if (name === "KeyboardEvent" || name === "PointerEvent") {
      return [replace(node.expression, "Event")];
    }
    if (name === "MouseEvent") {
      const [type, options] = node.arguments;
      return [
        replace(
          node,
          `Object.assign(new Event(${type.getText()}), ${options?.getText() ?? "{ detail: 0 }"})`,
        ),
      ];
    }
    return [];
  });

  return [
    ...hostInputs,
    ...eventInputs,
    replace(
      connectedButton,
      // Fabric exposes isConnected on host refs. These unit tests supply the host state as input.
      "function createConnectedButton() { return { isConnected: true }; }",
    ),
  ];
}

const publicHandles = {
  "../../alert-dialog/handle": ["AlertDialog", "alert-dialog"],
  "../../dialog/store/DialogHandle": ["Dialog", "dialog"],
  "../../menu/store/MenuHandle": ["Menu", "menu"],
  "../../popover/store/PopoverHandle": ["Popover", "popover"],
  "../../preview-card/store/PreviewCardHandle": ["PreviewCard", "preview-card"],
  "../../tooltip/store/TooltipHandle": ["Tooltip", "tooltip"],
};

function handleEdits(source) {
  const baseCleanup = findAll(
    source,
    (node) => ts.isCallExpression(node) && callName(node.expression) === "vi.useRealTimers",
  );
  if (baseCleanup.length !== 1) throw new Error("Review the handle timer cleanup");
  return [
    [0, 0, 'import { resetAnimationFrameScheduler } from "@rnbase-ui/utils/useAnimationFrame";\n'],
    ...editHostInputs(source),
    ...source.statements.filter(ts.isImportDeclaration).flatMap((statement) => {
      const handle = publicHandles[statement.moduleSpecifier.text];
      if (!handle || statement.importClause.isTypeOnly) return [];
      const [namespace, path] = handle;
      return [
        replace(
          statement,
          `import { ${namespace} } from "@rnbase-ui/react/${path}";\nconst create${namespace}Handle = ${namespace}.createHandle;`,
        ),
      ];
    }),
    // Jest 29's modern timers schedule requestAnimationFrame on a 16 ms boundary.
    ...findAll(
      source,
      (node) =>
        ts.isCallExpression(node) && callName(node.expression) === "vi.advanceTimersToNextFrame",
    ).map((node) => replace(node, "vi.advanceTimersByTime(16)")),
    // Discard any overlap frame left by a case whose subject is store attachment.
    replace(baseCleanup[0], "resetAnimationFrameScheduler(); vi.useRealTimers()"),
  ];
}

// Derive each expected Jest label from the pinned literal table. A renamed, repeated, or
// missing row must be visible to the inventory audit even when the run count is unchanged.
function exactParameterTitles(node, title, source) {
  if (callName(node.expression) !== "it.each") return undefined;
  const table = arrayLiteralOf(node.expression.arguments[0], source);
  if (!table || !table.elements.every(ts.isObjectLiteralExpression)) {
    throw new Error(`Review the popup utility parameter table for ${title}`);
  }
  return table.elements.map((row) =>
    title.replace(/\$(\w+)/g, (placeholder, key) => {
      const property = row.properties.find((entry) => entry.name?.getText() === key);
      const value = property?.initializer;
      if (value && ts.isStringLiteralLike(value)) return value.text;
      const literal = value?.getText();
      if (literal === "null" || literal === "undefined") return literal;
      throw new Error(`No literal ${placeholder} value for ${title}`);
    }),
  );
}

const behaviorCases = {
  [`${pathPrefix}store.test.ts`]: {
    coverageScope: "native-internal",
    exactParameterTitles,
    sourceEdits: storeEdits,
    importReplacements: {
      "./store": popupModule("store.native.js"),
      "../../internals/createBaseUIEventDetails": nativeModule(
        "internals/createBaseUIEventDetails.js",
      ),
    },
  },
  [`${pathPrefix}popupHandle.test.ts`]: {
    coverageScope: "native-internal",
    exactParameterTitles,
    sourceEdits: handleEdits,
    importReplacements: {
      "./popupHandle": popupModule("popupHandle.native.js"),
      "./popupTriggerMap": popupModule("popupTriggerMap.js"),
    },
  },
};

module.exports = { behaviorCases };

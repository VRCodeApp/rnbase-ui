import type { Edit, SgNode } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";

type Node = SgNode<TSX>;

const focusManager = "utils/popups/focus/FloatingFocusManager.tsx";

export function patchFocusRemoval(root: Node, file: string, edits: Edit[]) {
  if (file !== focusManager) return;

  function select(scope: Node, pattern: string, description: string) {
    const [match, duplicate] = scope.findAll({ rule: { pattern } });
    if (!match || duplicate) {
      throw new Error(`Focus restoration patch drift in ${file}: expected one ${description}`);
    }
    return match;
  }

  const handler = select(
    root,
    "function handleFocusOutside(event: FocusEvent) { $$$STATEMENTS }",
    "focusout handler",
  );
  const body = handler.parent()!;
  const effect = select(
    root,
    "React.useEffect(() => { $$$BEFORE function handleFocusOutside(event: FocusEvent) { $$$HANDLER } $$$AFTER }, [$$$DEPS])",
    "focusout effect",
  );
  const focusin = select(
    body,
    "function handleFocusIn(event: FocusEvent) { $$$STATEMENTS }",
    "focusin handler",
  );

  if (body.find({ rule: { pattern: "function restoreLostFocus() { $$$STATEMENTS }" } })) {
    select(handler, "restoreLostFocus()", "focusout restoration call");
    select(focusin, "watchFocusedChild(target)", "focusin observation call");
    select(body, "watchFocusedChild(activeElement(doc))", "initial observation call");
    return;
  }

  const restore = select(
    handler,
    `if (restoreFocus && currentTarget !== domReference &&
         !isElementVisible(target) && activeElement(doc) === doc.body) { $$$RESTORE }`,
    "focusout restoration block",
  );
  const restoration = restore.field("consequence")!;
  const popup = select(
    restoration,
    "if (restoreFocus === 'popup') { $$$RESTORE_POPUP }",
    "popup restoration branch",
  );
  const stop = select(popup, "return;", "popup restoration return");
  const frame = select(
    popup,
    "if (currentActiveElement == null || currentActiveElement === doc.body) { $$$FOCUS }",
    "deferred restoration guard",
  ).field("condition")!;
  const restoreStatements = restoration
    .commitEdits([
      stop.replace("return true;"),
      frame.replace(`(
                  store.select('open') &&
                  floatingFocusElement.isConnected &&
                  (currentActiveElement == null || currentActiveElement === doc.body)
                )`),
    ])
    .slice(1, -1)
    .trimEnd()
    .replace(/^ {4}/gm, "");

  // Preserve the original restoration and focusout close paths. Also handle a detached focused
  // child when the browser did not dispatch focusout, observing only its direct ancestor chain.
  const observation = `// Some browsers drop focus on removal without dispatching focusout.
    let observedFocus: Element | null = null;
    let disposed = false;
    const removalObserver =
      open && restoreFocus && floating
        ? new (ownerWindow(floating).MutationObserver)(() => {
            if (observedFocus && !observedFocus.isConnected) {
              stopWatchingFocusedChild();
              restoreLostFocus();
            }
          })
        : null;

    function stopWatchingFocusedChild() {
      observedFocus = null;
      removalObserver?.disconnect();
    }

    function watchFocusedChild(target: Element | null) {
      stopWatchingFocusedChild();
      if (!removalObserver || !target || target === floating || !contains(floating, target)) {
        return;
      }

      observedFocus = target;
      const { ShadowRoot } = ownerWindow(floating);
      // Track removals along the focus path without observing the entire subtree.
      for (
        let node = target.parentNode;
        node;
        node = node.parentNode ?? (node instanceof ShadowRoot ? node.host : null)
      ) {
        removalObserver.observe(node, { childList: true });
        if (node === floating) {
          break;
        }
      }
    }

    function restoreLostFocus() {
      if (
        disposed ||
        !store.select('open') ||
        !floatingFocusElement?.isConnected ||
        activeElement(doc) !== doc.body
      ) {
        return false;
      }
${restoreStatements}
      return false;
    }

    `;
  const start = focusin.range().start.index;
  edits.push({ startPos: start, endPos: start, insertedText: observation });

  const tabbable = select(
    focusin,
    "if (isTabbable(target)) { $$$STATEMENTS }",
    "last focused tabbable tracking",
  );
  const afterTabbable = tabbable.range().end.index;
  edits.push({
    startPos: afterTabbable,
    endPos: afterTabbable,
    insertedText: "\n      watchFocusedChild(target);",
  });

  const target = select(
    handler,
    "const target = getTarget(event) as HTMLElement | null;",
    "focusout target",
  );
  const afterTarget = target.range().end.index;
  edits.push({
    startPos: afterTarget,
    endPos: afterTarget,
    insertedText: `
      if (target === observedFocus) {
        stopWatchingFocusedChild();
      }`,
  });
  edits.push(
    restore.replace(`if (
          restoreFocus &&
          currentTarget !== domReference &&
          !isElementVisible(target) &&
          restoreLostFocus()
        ) {
          return;
        }`),
  );

  const cleanup = select(body, "return mergeCleanups($$$CLEANUPS);", "focus listener cleanup");
  const startCleanup = cleanup.range().start.index;
  edits.push({
    startPos: startCleanup,
    endPos: startCleanup,
    insertedText: "watchFocusedChild(activeElement(doc));\n\n    ",
  });
  const firstCleanup = select(
    cleanup,
    "anchorElement && addEventListener(anchorElement, 'focusout', handleFocusOutside)",
    "anchor focusout listener",
  );
  const beforeCleanup = firstCleanup.range().start.index;
  edits.push({
    startPos: beforeCleanup,
    endPos: beforeCleanup,
    insertedText: `() => {
        disposed = true;
        stopWatchingFocusedChild();
        restoreFocusFrame.cancel();
      },
      `,
  });

  const firstDependency = effect.getMultipleMatches("DEPS")[0];
  if (firstDependency?.text() !== "disabled") {
    throw new Error(`Focus restoration patch drift in ${file}: expected disabled dependency first`);
  }
  const beforeDependency = firstDependency.range().start.index;
  edits.push({
    startPos: beforeDependency,
    endPos: beforeDependency,
    insertedText: "open,\n    ",
  });
}

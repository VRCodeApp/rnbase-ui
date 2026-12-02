import type { Edit, SgNode } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";

type Node = SgNode<TSX>;

export function patchPopoverKeyboardFocus(root: Node, file: string, edits: Edit[]) {
  function requireOne(matches: Node[], description: string) {
    const [match, duplicate] = matches;
    if (!match || duplicate) {
      throw new Error(`Popover keyboard focus patch drift in ${file}: expected one ${description}`);
    }
    return match;
  }

  function one(scope: Node, pattern: string, description: string) {
    return requireOne(scope.findAll({ rule: { pattern } }), description);
  }

  function insert(position: number, insertedText: string) {
    edits.push({ startPos: position, endPos: position, insertedText });
  }

  if (file === "popover/popup/PopoverPopup.tsx") {
    const interaction = requireOne(
      root.findAll({
        rule: {
          pattern: {
            context: "<FloatingFocusManager openInteractionType={openMethod} />",
            selector: "jsx_attribute",
            strictness: "cst",
          },
        },
      }),
      "Popover focus manager interaction prop",
    );
    if (
      !interaction
        .parent()
        ?.children()
        .some((node) => node.text().startsWith("prioritizeKeyboardInitialFocus="))
    ) {
      insert(
        interaction.range().end.index,
        "\n      prioritizeKeyboardInitialFocus={openReason === REASONS.triggerPress && openMethod === 'keyboard'}",
      );
    }
    return;
  }

  if (file !== "utils/popups/focus/FloatingFocusManager.tsx") return;

  if (
    root.find({
      rule: {
        pattern:
          "const keyboardFocusTrigger = props.prioritizeKeyboardInitialFocus ? domReference : null;",
      },
    })
  ) {
    one(root, "openedByVirtualPress || keyboardTargetReady", "keyboard initial-focus option");
    return;
  }

  const props = one(
    root,
    "interface FloatingFocusManagerProps { $$$PROPS }",
    "focus manager props",
  );
  insert(
    props.range().end.index - 1,
    "  /** Settle initial focus from a keyboard trigger press before the next key. */\n  prioritizeKeyboardInitialFocus?: boolean | undefined;\n",
  );
  const anchor = one(
    root,
    "const domReference = store.useState('anchorElement');",
    "focus manager anchor binding",
  );
  insert(
    anchor.range().end.index,
    "\n  const keyboardFocusTrigger = props.prioritizeKeyboardInitialFocus ? domReference : null;",
  );
  const effect = one(
    root,
    "useIsoLayoutEffect(() => { $$$BODY }, [disabled, open, floatingFocusElement, getTabbableContent, initialFocusRef, openInteractionTypeRef, openRef, storeContext])",
    "initial focus layout effect",
  );
  const deps = effect
    .field("arguments")
    ?.children()
    .find((node) => node.is("array"));
  if (!deps)
    throw new Error(
      `Popover keyboard focus patch drift in ${file}: missing initial-focus dependencies`,
    );
  insert(deps.range().start.index + 1, "\n    keyboardFocusTrigger,");

  const request = one(effect, "void enqueueFocus(elToFocus, $OPTIONS);", "initial focus request");
  const options = request.getMatch("OPTIONS")!;
  const sync = requireOne(
    options.findAll({
      rule: { pattern: { context: "({ sync: openedByVirtualPress });", selector: "pair" } },
    }),
    "virtual press option",
  );
  edits.push(sync.replace("sync: openedByVirtualPress || keyboardTargetReady"));
  const openGuard = one(
    options,
    "if (!openRef.current) { return false; }",
    "closed-popup focus guard",
  );
  const comment = request.prev();
  if (!comment?.is("comment") || !comment.text().includes("rAF-cancel function")) {
    throw new Error(
      `Popover keyboard focus patch drift in ${file}: expected initial focus request comment`,
    );
  }
  insert(
    comment.range().start.index,
    `// A ready target can receive initial focus now so the next key sees the popup.
      const keyboardPress = keyboardFocusTrigger !== null && openEvent?.type === 'click';
      const keyboardTriggerHadFocus = keyboardPress && previouslyFocusedElement === keyboardFocusTrigger;
      const keyboardTargetReady =
        keyboardTriggerHadFocus &&
        activeElement(doc) === keyboardFocusTrigger &&
        elToFocus != null &&
        contains(floatingFocusElement, elToFocus) &&
        isElementVisible(elToFocus) &&
        !elToFocus.matches(':disabled') &&
        !closest(elToFocus, '[inert]');

      `,
  );
  insert(
    openGuard.range().end.index,
    `

          // A caller or descendant may have taken focus during the opening commit.
          if (keyboardTriggerHadFocus) {
            const current = activeElement(doc);
            if (current !== keyboardFocusTrigger && current !== doc.body) {
              return false;
            }
          }`,
  );
}

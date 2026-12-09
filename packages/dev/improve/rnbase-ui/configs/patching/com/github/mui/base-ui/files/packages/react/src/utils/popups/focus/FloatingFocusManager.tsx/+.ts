import type { Edit } from "#patch";
import type { Node } from "#patch";
import { definePatch, editStatements } from "#patch";

function patchPopoverKeyboardFocus(root: Node, file: string, edits: Edit[]) {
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

const focusManager = "utils/popups/focus/FloatingFocusManager.tsx";

function patchFocusRemoval(root: Node, file: string, edits: Edit[]) {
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

export default definePatch({
  shared(root, file, context) {
    patchPopoverKeyboardFocus(root, file, context.edits);
    patchFocusRemoval(root, file, context.edits);
  },
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @floating-ui/utils/dom",
        'import { AccessibilityInfo, findNodeHandle, Platform, TextInput, View } from "react-native";',
      );
      module.remove(
        "import from @base-ui/utils/addEventListener",
        "import from @base-ui/utils/mergeCleanups",
        "import from @base-ui/utils/useMergedRefs",
        "import from @base-ui/utils/useValueAsRef",
      );
      module.remove(
        "import from @base-ui/utils/useIsoLayoutEffect",
        "import from @base-ui/utils/useTimeout",
        "import from @base-ui/utils/platform",
      );
      module.replace(
        "import from @base-ui/utils/useAnimationFrame",
        `import {
  focusNativeDialogTarget,
  focusNativeHardwareMenuTarget,
  hasNativeHardwareInput,
  hasNativeHardwareMenuTarget,
  NativePopoverFocusContext,
  NativeContextMenuFocusContext,
  NativeModalTabContext,
  NativePopupEscapeRootsContext,
  NativePopupTabContext,
  NativePopupReturnExclusionContext,
  NativePopupViewFocusContext,
  nativeHardwareMenuTag,
  NativeRetainedEscapeTabContext,
} from "../../../internals/NativeHardwareKeyScope.native";

import { hasAndroidViewClickPayload, isNativeKeyboardActivation, nativeKeyboardEvent } from "../../../internals/nativeKeyboardEvent.native";

import { getNativeDismissalStore, nativeOverlayDescendantContains, registerNativeHardwareEscape } from "../portal/NativeOverlayLayer.native";
import { NativePortalAccessibilityContext } from "../portal/NativePortalHost.native";
import { FloatingRootStore } from "../floating-root/FloatingRootStore";
import { createChangeEventDetails } from "../../../internals/createBaseUIEventDetails";
import { REASONS } from "../../../internals/reasons";

import { useAnimationFrame } from "@base-ui/utils/useAnimationFrame";

import type { PopupInteractionStore } from "../types";

import type { FloatingFocusManagerProps as SharedFocusManagerProps } from "./FloatingFocusManager.tsx";

import {
  consumeNativeItemClose,
  consumeNativePopupMouseOpener,
  deferNativeOverlayFocus,
  firstNativePopupInitialFocus,
  getClosedNativeOverlayTrigger,
  getLastNativeOverlayFocus,
  getNativeParentModalFocus,
  getNativeFocusTarget,
  getNativeReferenceFocusTarget,
  getNativeFocusCandidates,
  getNativeTabbableChildren,
  hasNativeOverlayFocusOwner,
  NativeOverlayFocusContext,
  recordNativeItemClose,
  subscribeNativeOverlayFocus,
  type NativeOverlayFocusScope,
  type NativeFocusTarget,
} from "./NativeOverlayFocusContext.native";
import { nativePopupClosePressType, nativePopupItemPressType } from "../interactions/nativePopupItemMetadata.native";
import { nativeMouseTriggerFallback, nativePopupTriggerPressType } from "../interactions/useClick.native";

export type NativeOverlayFocus =
  | boolean
  | React.RefObject<NativeFocusTarget | null>
  | ((type: InteractionType) => NativeFocusTarget | boolean | null | void);

interface RetainedEscapeStore {
  select(key: "mounted" | "preventUnmountingOnClose"): boolean;
  subscribe(listener: () => void): () => void;
  context: { popupRef: React.RefObject<HTMLElement | null> };
}

export type FloatingFocusManagerProps = Omit<
  SharedFocusManagerProps,
  "initialFocus" | "returnFocus"
> & {
  initialFocus?: NativeOverlayFocus | undefined;
  initialFocusCandidates?: ReadonlySet<NativeFocusTarget> | undefined;
  defaultDialogPopup?: boolean | undefined;
  menuModalFocusFallback?: "implicit" | "resolved" | undefined;
  selectInitiallyOpenFocus?: boolean | "after-trigger" | undefined;
  initialFocusViaScope?: boolean | "descendant" | "popover" | undefined;
  focusScriptedPopup?: ((popup: HTMLElement, trigger: HTMLElement) => boolean) | undefined;
  focusPopupWithoutTabStop?: boolean | undefined;
  contextMenuPointerTime?: number | undefined;
  contextMenuPopupRef?: React.RefObject<HTMLElement | null> | undefined;
  returnFocus?: NativeOverlayFocus | undefined;
  /** Focuses editors and keyboard openings through Android's scope, which waits until the target is shown. */
  awaitNativeMount?: boolean | undefined;
  hiddenFocusPopup?: HTMLElement | null | undefined;
  restoreOnUnmount?: boolean | undefined;
  restorePreviousTrigger?: boolean | undefined;
  restoreItemTrigger?: boolean | undefined;
  restoreProgrammaticKeyboardClose?: boolean | undefined;
  /** Returns focus to the reference View through Android's scope after Escape. */
  restoreEscapeReference?: boolean | undefined;
  preserveFocusOnFocusOut?: boolean | undefined;
  restoreFocusOnTabClose?: boolean | undefined;
  retainedEscapeStore?: RetainedEscapeStore | undefined;
  retainedEscapeEditor?: React.RefObject<HTMLElement | null> | undefined;
};

const previousTriggerByStore = new WeakMap<object, NativeFocusTarget>();
const nativeContextMenuOrigin = Symbol();
const noRegisteredCandidates: ReadonlySet<NativeFocusTarget> = new Set();

function resolveFocus(
  option: NativeOverlayFocus | undefined,
  type: InteractionType,
  fallback: unknown,
) {
  const target = typeof option === "function" ? option(type) : option;
  const resolved =
    target && typeof target === "object" && "current" in target ? target.current : target;
  if (resolved === true || resolved === null || (resolved === undefined && option === undefined)) {
    return fallback;
  }
  return resolved;
}

export function focusNativeOverlayTarget(node: unknown, accessibilityOnly = false) {
  const target = getNativeFocusTarget(node);
  if (target) {
    if (!accessibilityOnly && !focusNativeHardwareMenuTarget(target)) {
      target.focus();
    }
    AccessibilityInfo.sendAccessibilityEvent?.(target, "focus");
  }
}

type NativePopupPressEvent = {
  currentTarget: unknown;
  target: unknown;
  nativeEvent?: { pointerId?: number; pointerType?: string };
};

export function useRestoreNativePopupFocusOnRemoval(
  store: PopupInteractionStore,
  isPopover: boolean,
) {
  const scope = React.useContext(NativeOverlayFocusContext);
  const popoverFocus = React.useContext(NativePopoverFocusContext);
  const frame = useAnimationFrame();
  const releaseFrame = useAnimationFrame();
  const mousePress = React.useRef<{ target: unknown; pointerId: number } | null>(null);
  const restoreAfterRemoval = useStableCallback((event: NativePopupPressEvent) => {
    const popup = getNativeFocusTarget(event.currentTarget);
    const focused = getNativeFocusTarget(TextInput.State.currentlyFocusedInput() ?? scope?.current.focused);
    const pressed = getNativeFocusTarget(event.target);
    // Android can enter touch mode and blur the pressed View before React receives pointerdown,
    // and Fabric delivers pointerdown on a child Text inside the focused Button.
    const active = focused ?? (Platform.OS === "android" && scope
      ? getLastNativeOverlayFocus(scope.current, pressed ?? event.target)
      : null);
    const pointer = event.nativeEvent;
    if (isPopover && pointer?.pointerType === "mouse" && typeof pointer.pointerId === "number") {
      mousePress.current = active && active !== popup &&
          (active === event.target || active === pressed || active.contains?.(event.target))
        ? { target: active, pointerId: pointer.pointerId }
        : null;
    }
    if (!popup || !active || active === popup ||
        (event.target !== active && !popup.contains?.(active))) {
      return;
    }
    const restore = (remainingFrames: number) => {
      const current = getNativeFocusTarget(TextInput.State.currentlyFocusedInput() ?? scope?.current.focused);
      const owner = getNativeDismissalStore();
      if (!store.select("open") || (current && current !== active) || (owner && owner !== store)) return;
      if (active.isConnected !== false || current) {
        // This frame can run before React commits the removal that the press caused.
        if (remainingFrames > 0) frame.request(() => restore(remainingFrames - 1));
        return;
      }
      const popupTag = isPopover && popoverFocus ? nativeHardwareMenuTag(popup as HTMLElement) : null;
      const scoped = popupTag != null
        ? popoverFocus?.focus(popupTag, popupTag)
        : focusNativeDialogTarget(store, popup as HTMLElement, popup, true);
      focusNativeOverlayTarget(popup, scoped);
    };
    frame.request(() => restore(3));
  });
  const recoverHiddenPress = useStableCallback((event: NativePopupPressEvent) => {
    const press = mousePress.current;
    mousePress.current = null;
    const pointer = event.nativeEvent;
    if (!press || press.target !== event.target || pointer?.pointerType !== "mouse" ||
        press.pointerId !== pointer.pointerId || !popoverFocus) return;
    const popup = getNativeFocusTarget(event.currentTarget);
    const target = getNativeFocusTarget(event.target);
    if (!popup || !target) return;
    const popupTag = nativeHardwareMenuTag(popup as HTMLElement);
    const targetTag = nativeHardwareMenuTag(target as HTMLElement);
    if (popupTag == null || targetTag == null) return;
    // Release can hide the host after the down event already blurred it in touch mode.
    // The Window checks the same host's visibility and any newer native focus after commit.
    releaseFrame.request(() => {
      const owner = getNativeDismissalStore();
      if (store.select("open") && (!owner || owner === store)) {
        popoverFocus.recoverHiddenPress(popupTag, targetTag);
      }
    });
  });
  const cancelHiddenPress = useStableCallback(() => { mousePress.current = null; });
  return { restoreAfterRemoval, recoverHiddenPress, cancelHiddenPress };
}

function useNativeFocusBoundary(
  store: PopupInteractionStore,
  scope: NativeOverlayFocusScope | undefined,
  popup: NativeFocusTarget | null,
  anchor: NativeFocusTarget | null,
  closeOnFocusOut: boolean,
  restoreFocus: boolean | "popup",
) {
  const frame = useAnimationFrame();
  React.useLayoutEffect(() => {
    if (!scope || !popup || (!closeOnFocusOut && !restoreFocus)) return;
    let subscribed = true;
    let lastTabbable: NativeFocusTarget | null = null;
    let order: NativeFocusTarget[] = [];

    function contains(root: NativeFocusTarget | null, host: NativeFocusTarget | undefined) {
      return !!root && !!host && (root === host || root.contains?.(host));
    }

    function isInside(target: NativeFocusTarget | undefined) {
      return contains(popup, target) || contains(anchor, target) ||
        store.context.triggerElements.hasMatchingElement((trigger) => contains(getNativeFocusTarget(trigger), target));
    }

    const record = (target: NativeFocusTarget | null) => {
      // A radio peer can become the group tab stop after the focused radio disappears.
      order = target && restoreFocus ? getNativeFocusCandidates(scope, popup) : [];
      lastTabbable = target && order.includes(target) ? target : null;
    };

    record(scope.focused);
    const stop = subscribeNativeOverlayFocus(scope, (change) => {
      if (change.kind === "focus") {
        frame.cancel();
        record(change.target);
        const { previous, target, nativeEvent } = change;
        if (!closeOnFocusOut || !isInside(previous) || isInside(target)) return;
        queueMicrotask(() => {
          const owner = getNativeDismissalStore();
          if (subscribed && store.select("open") && scope.focused === target && (!owner || owner === store)) {
            store.setOpen(false, createChangeEventDetails(REASONS.focusOut, nativeEvent as FocusEvent));
          }
        });
      } else if (change.target === lastTabbable) {
        const lost = change.target;
        const index = order.indexOf(lost);
        frame.request(() => {
          const editor = getNativeFocusTarget(TextInput.State.currentlyFocusedInput());
          const current = getNativeFocusTarget(scope.focused);
          const eligible = getNativeTabbableChildren(scope, popup);
          const owner = getNativeDismissalStore();
          if (!store.select("open") || editor || current || eligible.includes(lost) || (owner && owner !== store)) return;
          if (restoreFocus === "popup") {
            // Pointer-triggered detach is handled separately. This host stayed mounted.
            if (lost.isConnected !== false) focusNativeOverlayTarget(popup);
            return;
          }
          const following = order.slice(index + 1).find((target) => eligible.includes(target));
          const target = following ?? order.slice(0, index).reverse().find((item) => eligible.includes(item));
          focusNativeOverlayTarget(target ?? eligible[0] ?? popup);
        });
      }
    });
    return () => {
      subscribed = false;
      stop();
      frame.cancel();
    };
  }, [anchor, closeOnFocusOut, frame, popup, restoreFocus, scope, store]);
}`,
      );
      module.remove(
        "import from @base-ui/utils/owner",
        "import from @base-ui/utils/shadowDom",
        "import from ./FocusGuard",
        "import from ../element",
        "import from ../event",
        'import { tabbable , focusable , isOutsideEvent , isTabbable , getNextTabbable , getPreviousTabbable , getTabbableNearElement , } from "./tabbable" ;',
        'import type { FocusableElement } from "./tabbable" ;',
        "import from ../../../internals/composite/listIndex",
        "import from ../types",
        "import from ../../../internals/createBaseUIEventDetails",
        "import from ../../../internals/reasons",
        "import from ../createAttribute",
        "import from ./enqueueFocus",
        "import from ./markOthers",
        "import from ../portal/FloatingPortal",
        "import from ../../../internals/constants",
        "import from ../../../internals/types",
        "import from ../../resolveRef",
        "function getEventType",
        "const LIST_LIMIT",
        "let previouslyFocusedElements",
        "function clearDisconnectedPreviouslyFocusedElements",
        "function addPreviouslyFocusedElement",
        "function getPreviouslyFocusedElement",
        "function getFirstTabbableElement",
        "function getLabels",
        "function handleTabIndex",
        "export interface FloatingFocusManagerProps",
      );
      module.signature(
        "export function FloatingFocusManager",
        `export function FloatingFocusManager({
  store,
  children,
  disabled = false,
  modal = true,
  getInsideElements,
  closeOnFocusOut,
  initialFocus,
  initialFocusCandidates,
  defaultDialogPopup = false,
  menuModalFocusFallback,
  selectInitiallyOpenFocus = false,
  initialFocusViaScope = false,
  focusScriptedPopup,
  focusPopupWithoutTabStop = false,
  contextMenuPointerTime,
  contextMenuPopupRef,
  explicitReturnFocus,
  returnFocus,
  restoreFocus,
  awaitNativeMount = false,
  hiddenFocusPopup,
  restoreOnUnmount = false,
  restorePreviousTrigger = false,
  restoreItemTrigger = false,
  restoreProgrammaticKeyboardClose = false,
  restoreEscapeReference = false,
  preserveFocusOnFocusOut = false,
  restoreFocusOnTabClose = false,
  retainedEscapeStore,
  retainedEscapeEditor,
  openInteractionType,
  previousFocusableElement,
}: FloatingFocusManagerProps) `,
      );
      {
        const body = module.body("export function FloatingFocusManager");
        body.remove("const { store");
        body.replace(
          "const domReference",
          `const anchor = store.useState("anchorElement");

const element = store.useState("positionerElement");

const privateManager = store instanceof FloatingRootStore;
const registerModalTab = React.useContext(NativeModalTabContext);
React.useLayoutEffect(() => {
  if (!registerModalTab || !privateManager || !open || disabled || !modal) return;
  const tag = nativeHardwareMenuTag(element);
  if (tag != null) return registerModalTab(tag);
}, [disabled, element, modal, open, privateManager, registerModalTab]);
const closeWhenFocusLeaves = !modal && (closeOnFocusOut ?? privateManager);
const focusScope = React.useContext(NativeOverlayFocusContext);
const accessibilityScope = React.useContext(NativePortalAccessibilityContext);
const privatePortal = privateManager && accessibilityScope != null &&
  (accessibilityScope.store == null || accessibilityScope.store === store);
const tabBoundary = React.useContext(NativePopupTabContext);
React.useLayoutEffect(() => {
  if (!privatePortal || modal || !open || disabled || !tabBoundary) return;
  const popupTag = nativeHardwareMenuTag(element);
  const triggerTag = nativeHardwareMenuTag(anchor);
  if (popupTag == null || triggerTag == null) return;
  return tabBoundary.register({
    popupTag, triggerTag, backwardOnly: false,
    onTab(event, moveFocus) {
      if (!store.select("open")) return;
      const owner = getNativeDismissalStore();
      if (owner && owner !== store) return;
      // With no outside tab stop, the keyboard scope can still return to the trigger.
      if (!closeWhenFocusLeaves) {
        moveFocus();
        return;
      }
      const details = createChangeEventDetails(REASONS.focusOut, event as KeyboardEvent);
      store.setOpen(false, details);
      if (!details.isCanceled) requestAnimationFrame(() => {
        if (!store.select("open")) moveFocus();
      });
    },
  });
}, [anchor, closeWhenFocusLeaves, disabled, element, modal, open, privatePortal, store, tabBoundary]);
const resolveInsideElements = useStableCallback(() => getInsideElements?.() ?? []);
const registerInside = open && modal && !disabled && getInsideElements &&
  accessibilityScope?.store === store ? accessibilityScope.registerInside : undefined;
React.useLayoutEffect(() => registerInside?.(resolveInsideElements), [registerInside, resolveInsideElements]);
React.useLayoutEffect(() => {
  if (registerInside) accessibilityScope?.refreshInside();
});

const setRetainedEscapeTab = React.useContext(NativeRetainedEscapeTabContext);
const cancelRetainedEscape = React.useRef<(() => void) | null>(null);
const recoveryPopup = restoreFocus === "popup" ? getNativeFocusTarget(hiddenFocusPopup) : null;
const popoverFocus = React.useContext(NativePopoverFocusContext);
const excludePopupReturn = React.useContext(NativePopupReturnExclusionContext);
React.useLayoutEffect(() => {
  if (!excludePopupReturn || !open || disabled || !modal || returnFocus !== false ||
      !(store instanceof FloatingRootStore)) return;
  const popupTag = nativeHardwareMenuTag(element);
  const referenceTag = nativeHardwareMenuTag(anchor);
  if (popupTag != null && referenceTag != null) return excludePopupReturn(popupTag, referenceTag);
}, [anchor, disabled, element, excludePopupReturn, modal, open, returnFocus, store]);
const focusPopupView = React.useContext(NativePopupViewFocusContext);
// An empty native View has no keyboard target until the active modal makes it focusable.
const emptyModalView = open && !disabled && modal && focusPopupView &&
  (initialFocus === undefined || initialFocus === true) &&
  React.isValidElement<React.ComponentProps<typeof View>>(children) && children.type === View &&
  children.props.children == null && children.props.focusable !== false &&
  (children.props.tabIndex !== -1 || (privateManager && registerModalTab))
  ? children : null;
const contextMenuFocus = React.useContext(NativeContextMenuFocusContext);
const recoveryPopupTag = popoverFocus ? nativeHardwareMenuTag(recoveryPopup as HTMLElement | null) : null;

React.useLayoutEffect(() => {
  if (open && !disabled && recoveryPopupTag != null) {
    return popoverFocus?.register(recoveryPopupTag);
  }
  return undefined;
}, [disabled, open, popoverFocus, recoveryPopupTag]);

useNativeFocusBoundary(
  store,
  open && !disabled ? focusScope?.current : undefined,
  recoveryPopup ?? getNativeFocusTarget(element),
  getNativeFocusTarget(anchor),
  closeWhenFocusLeaves,
  recoveryPopup ? (recoveryPopupTag == null ? "popup" : false) : restoreFocus === true,
);

const wasOpen = React.useRef(false);

const previousFocus = React.useRef<NativeFocusTarget | null>(null);
const previousItemClose = React.useRef<ReturnType<typeof consumeNativeItemClose>>(null);

const returnTarget = React.useRef<Element | null>(null);
const returnPopup = React.useRef<NativeFocusTarget | null>(null);

const preferPreviousFocus = React.useRef(false);

const wasModal = React.useRef(false);

const focusCycle = React.useRef(0);

const closeType = React.useRef<InteractionType>("touch");
const mouseClosePress = React.useRef(false);
const focusOutKind = React.useRef<"outside" | "tab" | null>(null);
const focusOutInteraction = React.useRef<number | undefined>(undefined);
const contextMenuTabPopup = React.useRef<number | null>(null);
const closedFromMouseLeave = React.useRef(false);
const outsidePressTarget = React.useRef<unknown>(null);
const closingFromEscape = React.useRef(false);
const openedByPointer = React.useRef(false);

React.useLayoutEffect(() => {
    const events = store.context.events;
    function onChange(details: { open: boolean; reason: string; nativeEvent?: Event }) {
      if (!details.open) {
        const event = details.nativeEvent;
        const itemPress = details.reason === "item-press" && event
          ? nativePopupItemPressType.get(event)
          : undefined;
        const triggerPress = details.reason === "trigger-press" && event
          ? nativePopupTriggerPressType.get(event)
          : undefined;
        // A handled Tab close prevents traversal. A native focus-out already has a destination.
        const focusOut = details.reason === "focus-out";
        const contextTag = focusOut && event && "rnbaseContextMenuTab" in event
          ? event.rnbaseContextMenuTab : null;
        contextMenuTabPopup.current = typeof contextTag === "number" ? contextTag : null;
        const tabClose = restoreFocusOnTabClose && focusOut &&
          event != null && "key" in event && event.key === "Tab" &&
          !("menuTabTarget" in event || "popupTabBinding" in event);
        const keyboard = contextMenuTabPopup.current !== null || tabClose || details.reason === "escape-key" ||
          (details.reason === "item-press" && event != null &&
            (isNativeKeyboardActivation(event) || "key" in event || event.type?.startsWith("key")));
        const closePress = event && (details.reason === REASONS.closePress || details.reason === REASONS.itemPress)
          ? nativePopupClosePressType.get(event)
          : undefined;
        // Stock Android Enter on Close delivers a View click without pointer metadata.
        const stockProgrammaticClose = details.reason === REASONS.closePress &&
          Platform.OS === "android" && preferPreviousFocus.current &&
          (wasModal.current || restoreProgrammaticKeyboardClose) &&
          hasAndroidViewClickPayload(event);
        closeType.current = itemPress ?? triggerPress ??
          (stockProgrammaticClose ? "keyboard" : closePress) ?? (keyboard ? "keyboard" : "touch");
        mouseClosePress.current = details.reason === REASONS.closePress && closePress === "mouse";
        closingFromEscape.current = details.reason === REASONS.escapeKey &&
          event != null && "key" in event && event.key === "Escape";
        focusOutInteraction.current = focusOut ? focusScope?.current.interactions : undefined;
        focusOutKind.current = tabClose ? "tab" : focusOut ? "outside" : null;
        outsidePressTarget.current = details.reason === REASONS.outsidePress ? event?.target : null;
        const pointerType = event && "pointerType" in event ? event.pointerType : undefined;
        // React Native can omit the event type from the pointer payload.
        closedFromMouseLeave.current = details.reason === "trigger-hover" &&
          ((event?.type === "mouseleave" && (pointerType == null || pointerType === "mouse")) ||
            (pointerType === "mouse" && (!event?.type || event.type === "pointerleave")));
        if (details.reason === "item-press" && focusScope) {
          recordNativeItemClose(focusScope.current, store, returnTarget.current, closeType.current);
        }
      }
    }
    events.on("openChange", onChange);
    return () => events.off("openChange", onChange);
  }, [focusScope, restoreFocusOnTabClose, restoreProgrammaticKeyboardClose, store]);

const runInitialFocus = useStableCallback((
    accessibilityActivation: boolean,
    deferStockEditor?: (
      popup: NativeFocusTarget,
      target: NativeFocusTarget,
      candidates: ReadonlySet<NativeFocusTarget>,
    ) => void,
  ) => {
    // A sibling Dialog opened by an item has no trigger event of its own.
    const type = openInteractionType ??
      (previousItemClose.current?.interactionType === "keyboard" ? "keyboard" : "touch");
    const resolved = resolveFocus(initialFocus, type, null);
    const popup = getNativeFocusTarget(hiddenFocusPopup) ?? getNativeFocusTarget(element);
    let target = resolved === null ? popup : resolved;
    const current = getNativeFocusTarget(TextInput.State.currentlyFocusedInput() ?? focusScope?.current.focused);
    const selectInitial = openInteractionType === null && (selectInitiallyOpenFocus === true ||
      (selectInitiallyOpenFocus === "after-trigger" && !current && previousTriggerByStore.has(store)));
    // A detached Dialog trigger can unmount with its Menu before initial focus runs.
    const modalFromMenu = Platform.OS === "android" && modal && restoreItemTrigger &&
      (hasNativeHardwareMenuTarget(anchor) || (!getNativeFocusTarget(anchor) &&
        hasNativeHardwareMenuTarget(previousItemClose.current?.anchor)));
    const opening = store.context.openEvent;
    const clicked = opening &&
      (hasAndroidViewClickPayload(opening) || opening.type === "click" || "changedTouches" in opening ||
        ("pointerType" in opening && opening.pointerType === "mouse" &&
          "button" in opening && opening.button === 0));
    // Standalone private managers receive the popup ref without a public component's candidate set.
    const discoverPrivate = Platform.OS === "android" && privateManager && initialFocusCandidates === undefined &&
      (modal || (initialFocus === undefined && (clicked || (privatePortal && !opening))));
    const candidates = initialFocusCandidates ?? (discoverPrivate && popup && focusScope
      ? new Set(getNativeTabbableChildren(focusScope.current, popup))
      : discoverPrivate ? noRegisteredCandidates : undefined);
    if (candidates && resolved !== false && resolved !== undefined) {
      if (current && (candidates.has(current) || popup?.contains?.(current))) return;
    }
    if (candidates && (selectInitial || (resolved === null && (type !== "touch" || discoverPrivate)))) {
      const owner = getNativeDismissalStore();
      if (owner && owner !== store) return;
      // A registered Menu item remains the native key owner until focus reaches
      // the Dialog. Include stock Pressables which have no Base UI registration.
      const first = firstNativePopupInitialFocus(candidates, popup, modalFromMenu || discoverPrivate);
      if (popup && first && !candidates.has(first) &&
          typeof (first as React.ComponentRef<typeof TextInput>).clear === "function" && deferStockEditor) {
        deferStockEditor(popup, first, candidates);
        return;
      }
      target = first ?? popup;
    }
    if (target) {
      const owner = getNativeDismissalStore();
      // The non-tabbable Popover container can hold native focus for one visit.
      const focusPopoverContainer = initialFocusViaScope === "popover" && target === popup;
      const targetTag = (selectInitial || focusPopoverContainer) && recoveryPopupTag != null
        ? nativeHardwareMenuTag(target as HTMLElement)
        : null;
      // A stock click from a Menu item can have no preceding pointer event.
      // Move focus into the Dialog even when React Native's View focus flag is off.
      const keyboardFromMenu = type === "keyboard" && restoreItemTrigger &&
        hasNativeHardwareMenuTarget(anchor) && element?.contains?.(target as unknown as Node);
      const contextPopup = getNativeFocusTarget(contextMenuPopupRef?.current);
      const contextPopupTag = contextMenuPointerTime !== undefined && contextMenuFocus && contextPopup
        ? findNodeHandle(contextPopup) : null;
      const contextTargetTag = contextPopupTag == null ? null : findNodeHandle(target as NativeFocusTarget);
      const focusContextMenu = contextPopupTag != null && contextTargetTag != null;
      if (focusContextMenu && (!owner || owner === store)) {
        contextMenuFocus?.focus(contextPopupTag, contextTargetTag, contextMenuPointerTime!);
      }
      // A default empty modal needs a real window focus owner before Menu handles the next Tab.
      const defaultFocus = resolved === null || (type === "touch" && menuModalFocusFallback === "implicit");
      const modalFallback = menuModalFocusFallback !== undefined && modalFromMenu && target === popup &&
        defaultFocus && (type !== "touch" || (initialFocusCandidates != null &&
          !firstNativePopupInitialFocus(initialFocusCandidates, popup, true)));
      const privateChild = discoverPrivate && target !== popup && popup?.contains?.(target as unknown as Node);
      const scopeInitialFocus = privateChild || (emptyModalView != null && target === element) || initialFocusViaScope === true ||
        ((initialFocusViaScope === "descendant" || initialFocusViaScope === "popover") && target !== popup);
      // Android runs a stock focus command before pending mounts, and a View ignores it.
      const popupEditor = awaitNativeMount &&
        typeof (target as { clear?: unknown }).clear === "function";
      const shownFocus = popupEditor || (awaitNativeMount && type === "keyboard");
      const keyboardFocused = (!owner || owner === store) && (
        focusContextMenu ||
        (focusScriptedPopup && type === "keyboard" && target === popup && anchor &&
          hasAndroidViewClickPayload(store.context.openEvent) &&
          focusScriptedPopup(target as HTMLElement, anchor as HTMLElement)) ||
        (targetTag != null && recoveryPopupTag != null && popoverFocus?.focus(recoveryPopupTag, targetTag)) ||
        focusNativeDialogTarget(store, target as HTMLElement, popup, modalFallback) ||
        ((type === "mouse" || accessibilityActivation || scopeInitialFocus || keyboardFromMenu || shownFocus) &&
          focusPopupView?.(target as HTMLElement, target === element && emptyModalView?.props.tabIndex === -1,
            focusPopupWithoutTabStop && target === popup, popupEditor))
      );
      // On touch, a popup View's stock focus command can focus a descendant editor.
      const touchPopup = Platform.OS === "android" && initialFocusCandidates && type === "touch" && target === popup;
      focusNativeOverlayTarget(target, keyboardFocused || target === element || touchPopup);
      // With pointer events off, a stock mouse release takes the touch route.
      // The Toolbar's default popup is also the intended focus owner for a real touch.
      if ((!owner || owner === store) && defaultDialogPopup && target === popup &&
          (type === "keyboard" || type === "mouse" || openInteractionType === "touch") && anchor) {
        const tag = nativeHardwareMenuTag(target);
        if (tag != null) popoverFocus?.focusToolbarDialog?.(tag);
      }
    }
  });

const restore = useStableCallback(
    (
      cycle: number,
      inputAtClose: NativeFocusTarget | null,
      interactions: number | undefined,
      hardwareReturnFocus?: { value: NativeOverlayFocus | undefined },
    ) => {
      const currentInput = TextInput.State.currentlyFocusedInput();
      if (
        store.select("open") ||
        focusCycle.current !== cycle ||
        focusScope?.current.interactions !== interactions ||
        (currentInput && currentInput !== inputAtClose)
      ) {
        return;
      }
      if (focusOutKind.current === "tab") {
        // An onOpenChange handler can choose a different destination before restoration.
        const focused = getNativeFocusTarget(currentInput ?? focusScope?.current.focused);
        if (focused && focused !== element &&
            (element?.contains ? !element.contains(focused) : focused === currentInput)) {
          return;
        }
      }
      const reference =
        getNativeFocusTarget(
          previousFocusableElement && "current" in previousFocusableElement
            ? previousFocusableElement.current
            : previousFocusableElement,
        ) ?? getNativeReferenceFocusTarget(focusScope?.current, returnTarget.current);
      const previous =
        getClosedNativeOverlayTrigger(previousFocus.current) ?? getNativeFocusTarget(previousFocus.current);
      const rememberedTrigger = restorePreviousTrigger
        ? getNativeFocusTarget(previousTriggerByStore.get(store))
        : null;
      const itemTrigger = getNativeFocusTarget(previousItemClose.current?.anchor);
      const fallback = (preferPreviousFocus.current
        ? (previous ?? reference)
        : (reference ?? previous)) ?? itemTrigger ??
        rememberedTrigger ?? getNativeParentModalFocus(store);
      const option = hardwareReturnFocus ? hardwareReturnFocus.value : returnFocus;
      if (option === undefined && closedFromMouseLeave.current) {
        return;
      }
      const pressed = outsidePressTarget.current;
      if (option === undefined && currentInput && pressed != null &&
          (pressed === currentInput || pressed === findNodeHandle(currentInput))) {
        return;
      }
      const target = resolveFocus(option, closeType.current, fallback);
      if (target) {
        // Another modal overlay opened while this popup closed must keep focus instead of losing
        // it to this popup's return target outside that modal owner.
        const activeOwner = getNativeDismissalStore();
        if (
          activeOwner &&
          activeOwner !== store &&
          // A plain FloatingRootStore has no modal selector.
          typeof (activeOwner as { selectors?: Record<string, unknown> }).selectors?.modal === "function" &&
          (activeOwner as { select(key: string): unknown }).select("modal") === true &&
          !nativeOverlayDescendantContains(activeOwner, (host) => {
            const descendant = getNativeFocusTarget(host);
            return descendant === target || descendant?.contains?.(target) === true;
          })
        ) {
          const ownerContext = (
            activeOwner as {
              context: {
                popupRef?: React.RefObject<NativeFocusTarget | null>;
                positionerElement?: NativeFocusTarget | null;
              };
            }
          ).context;
          const ownerPopup = getNativeFocusTarget(
            ownerContext.positionerElement ?? ownerContext.popupRef?.current,
          );
          if (!ownerPopup || (target !== ownerPopup && ownerPopup.contains?.(target) === false)) {
            return;
          }
        }
        // A private modal can close programmatically. A kept-mounted nonmodal can
        // close through Escape, as can a Popover. Their reference Views need scoped focus
        // on stock Android, where imperative View focus is off.
        const privateReferenceReturn = Platform.OS === "android" &&
          ((store instanceof FloatingRootStore && (wasModal.current || closingFromEscape.current)) ||
            (restoreEscapeReference && closingFromEscape.current)) &&
          (option === undefined || option === true) && target === reference &&
          typeof (target as React.ComponentRef<typeof TextInput>).clear !== "function";
        if (explicitReturnFocus === false || privateReferenceReturn) {
          const focused = getNativeFocusTarget(currentInput ?? focusScope?.current.focused);
          const popup = returnPopup.current;
          // An internal return target should only take focus from inside the popup tree.
          // Older host refs without containment cannot tell us whether focus left it.
          if (focused && focused !== target && focused !== popup && popup?.contains &&
              !popup.contains(focused) && !nativeOverlayDescendantContains(store, (element) => {
                const descendant = getNativeFocusTarget(element);
                return descendant === focused || descendant?.contains?.(focused) === true;
              })) {
            return;
          }
        }
        // Stock View focus may be disabled. For a programmatic popup dismissed by
        // keyboard, a scoped return can reach its observed opener or a modal's item trigger.
        const alreadyFocused = target === currentInput || target === focusScope?.current.focused;
        const programmaticKeyboardReturn =
          preferPreviousFocus.current && option === undefined && closeType.current === "keyboard" &&
          ((wasModal.current && initialFocusViaScope && (target === previous || target === itemTrigger)) ||
            (restoreProgrammaticKeyboardClose && (target === previous || target === rememberedTrigger))) &&
          typeof (target as React.ComponentRef<typeof TextInput>).clear !== "function";
        let toolbarDialogReturn = false;
        if (defaultDialogPopup && closingFromEscape.current && option === undefined &&
            target === reference) {
          for (let owner = (target as unknown as HTMLElement).parentElement; owner; owner = owner.parentElement) {
            if (owner.tagName === "RN:RnbaseToolbarFocus") {
              toolbarDialogReturn = true;
              break;
            }
          }
        }
        // A caller can focus a different editor while accepting the close.
        if (toolbarDialogReturn && currentInput && !returnPopup.current?.contains?.(currentInput)) return;
        // A ref can point to an ordinary Android View outside the popup. The
        // hosting scope can focus that View even when imperative View focus is off.
        const keyboardReturnToRef = closeType.current === "keyboard" && option != null &&
          typeof option === "object" && typeof (target as React.ComponentRef<typeof TextInput>).clear !== "function";
        const privateResolvedView = Platform.OS === "android" && privateManager && wasModal.current &&
          typeof option === "function" && !!getNativeFocusTarget(target) &&
          typeof (target as React.ComponentRef<typeof TextInput>).clear !== "function";
        const scopeFocused = !alreadyFocused &&
          (closeType.current === "mouse" || privateReferenceReturn || keyboardReturnToRef || programmaticKeyboardReturn || toolbarDialogReturn || privateResolvedView) &&
          focusPopupView?.(target as HTMLElement);
        focusNativeOverlayTarget(
          target,
          alreadyFocused || scopeFocused,
        );
      } else if (option === true || option === undefined) {
        if (currentInput && element?.contains?.(currentInput)) {
          currentInput.blur();
        }
      }
    },
  );

const restoreAfterClose = useStableCallback(
    (unmounting = false, hardwareReturnFocus?: { value: NativeOverlayFocus | undefined }) => {
      // A standalone private modal has no persistent public Root to schedule its return.
      const privateModalUnmount = Platform.OS === "android" && unmounting && wasModal.current && privateManager;
      if (
        !wasOpen.current ||
        store.select("open") ||
        (unmounting && !privateModalUnmount && !hasNativeOverlayFocusOwner(store))
      ) {
        return;
      }
      wasOpen.current = false;
      const contextPopupTag = contextMenuTabPopup.current;
      if (contextPopupTag != null && contextMenuFocus) {
        const target = resolveFocus(returnFocus, "keyboard", nativeContextMenuOrigin);
        const explicitTarget = getNativeFocusTarget(target);
        const targetTag = target === nativeContextMenuOrigin ? 0 : explicitTarget && findNodeHandle(explicitTarget);
        if (targetTag != null) contextMenuFocus.restore(contextPopupTag, targetTag);
        return;
      }
      // A controlled popup can ignore the focus-out request and later close through a separate press.
      const sameFocusOut = focusOutInteraction.current === focusScope?.current.interactions;
      if ((preserveFocusOnFocusOut || (closeWhenFocusLeaves && sameFocusOut)) && focusOutKind.current === "outside") {
        return;
      }
      const cycle = focusCycle.current;
      const inputAtClose = TextInput.State.currentlyFocusedInput();
      const interactions = focusScope?.current.interactions;
      const run = () => restore(cycle, inputAtClose, interactions, hardwareReturnFocus);
      if (retainedEscapeStore && closingFromEscape.current && retainedEscapeStore.select("mounted")) {
        const anchorTag = !retainedEscapeEditor && setRetainedEscapeTab && focusScope && openedByPointer.current
          ? nativeHardwareMenuTag(returnTarget.current as HTMLElement | null) : null;
        const popup = retainedEscapeStore.context.popupRef.current;
        const manuallyRetained = retainedEscapeStore.select("preventUnmountingOnClose");
        const waitingForPointerExit = anchorTag != null &&
          (manuallyRetained || (!globalThis.BASE_UI_ANIMATIONS_DISABLED && typeof popup?.getAnimations === "function"));
        const editor = getNativeFocusTarget(retainedEscapeEditor?.current);
        const waitingForEditorExit = manuallyRetained && editor != null && editor === inputAtClose;
        if (waitingForPointerExit || waitingForEditorExit) {
          const focusedAtClose = getNativeFocusTarget(inputAtClose ?? focusScope?.current.focused);
          if (focusedAtClose && popup?.contains && !popup.contains(focusedAtClose as unknown as Node)) return;

          // Only release the default return when the root finishes its retained close.
          // A delivered focus change may happen without a new input event.
          const unsubscribe = retainedEscapeStore.subscribe(() => {
            if (!store.select("open") && retainedEscapeStore.select("mounted")) return;
            cancelRetainedEscape.current?.();
            if (!store.select("open")) {
              queueMicrotask(() => {
                const focused = getNativeFocusTarget(TextInput.State.currentlyFocusedInput() ?? focusScope?.current.focused);
                if (!focused || focused === focusedAtClose || popup?.contains?.(focused as unknown as Node)) run();
              });
            }
          });
          cancelRetainedEscape.current = () => {
            unsubscribe();
            cancelRetainedEscape.current = null;
            if (anchorTag != null) setRetainedEscapeTab?.(undefined);
          };
          if (anchorTag != null) setRetainedEscapeTab?.(anchorTag);
          return;
        }
      }
      // An Android mouse Close can return to its already mounted trigger in the closing commit.
      // Waiting for the modal frames allows Android to focus an unrelated editor when the popup unmounts.
      const mouseCloseToTrigger = wasModal.current && focusPopupView && returnFocus === undefined &&
        mouseClosePress.current && !preferPreviousFocus.current && getNativeFocusTarget(returnTarget.current);
      // Native removal can choose an unrelated default View before the modal's deferred
      // return. Submit a private manager's ref or default reference in the closing commit.
      const canReturnOnUnmount = privateModalUnmount && (!inputAtClose || returnPopup.current?.contains?.(inputAtClose));
      const privateReturnRef = canReturnOnUnmount && returnFocus != null && typeof returnFocus === "object" &&
        returnFocus.current != null;
      const privateDefaultReturn = canReturnOnUnmount && (returnFocus === undefined || returnFocus === true);
      const privateResolver = canReturnOnUnmount && typeof returnFocus === "function";
      const immediateReturn = mouseCloseToTrigger || privateReturnRef || privateDefaultReturn || privateResolver;
      if (!immediateReturn && (wasModal.current || restoreOnUnmount) && deferNativeOverlayFocus(store, run)) {
        return;
      }
      if (!unmounting || immediateReturn) {
        queueMicrotask(run);
      }
    },
  );

const popupKeyDown = React.isValidElement<{ onKeyDown?: React.KeyboardEventHandler }>(children)
    ? children.props.onKeyDown
    : undefined;

const registerPopupEscape = React.useContext(NativePopupEscapeRootsContext);
const privatePopupHandlesEscape = privateManager && !modal && !!popupKeyDown;
React.useLayoutEffect(() => {
  if (!registerPopupEscape || !privatePopupHandlesEscape || !open || disabled) return;
  const tag = nativeHardwareMenuTag(element);
  if (tag != null) return registerPopupEscape(tag);
}, [disabled, element, open, privatePopupHandlesEscape, registerPopupEscape]);

const onHardwareEscape = useStableCallback((event: React.KeyboardEvent) => {
    const focusedInput = TextInput.State.currentlyFocusedInput() as unknown as Element | null;
    popupKeyDown?.(
      nativeKeyboardEvent(event, event.key, focusedInput ?? undefined, element ?? undefined),
    );
    // A hosted nonmodal menu may unmount in the close commit, before the
    // focus manager can observe its closed state. Its trigger can also be
    // cleared in that commit, so retain the return option from the open menu.
    if (event.key === "Escape" && hasNativeHardwareMenuTarget(returnTarget.current)) {
      restoreAfterClose(false, { value: returnFocus });
    }
  });

React.useLayoutEffect(() => {
    if (hasNativeHardwareInput && open && !disabled && popupKeyDown) {
      return registerNativeHardwareEscape(store, onHardwareEscape);
    }
    return undefined;
  }, [disabled, onHardwareEscape, open, popupKeyDown, store]);

React.useLayoutEffect(() => {
    // Some native modal closes remove the popup in the same commit that closes
    // its store. Its persistent Root can still restore focus after dismissal.
    return () => {
      if (wasModal.current || restoreOnUnmount) {
        queueMicrotask(() => restoreAfterClose(true));
      }
    };
  }, [restoreAfterClose, restoreOnUnmount]);

React.useLayoutEffect(() => () => cancelRetainedEscape.current?.(), []);

React.useLayoutEffect(() => {
    if (!open || disabled) {
      return;
    }
    const programmatic = openInteractionType === null;
    openedByPointer.current = openInteractionType === "mouse" || openInteractionType === "touch" ||
      openInteractionType === "pen";
    const changedAnchor = returnTarget.current !== anchor;
    if (!wasOpen.current) {
      previousItemClose.current = restoreItemTrigger && focusScope
        ? consumeNativeItemClose(focusScope.current, store)
        : null;
    }
    if (!wasOpen.current || (programmatic && changedAnchor)) {
      const active = getNativeFocusTarget(
        focusScope?.current.focused ?? TextInput.State.currentlyFocusedInput(),
      );
      if (active && active !== element && !element?.contains?.(active)) {
        previousFocus.current = active;
      } else if (programmatic && restorePreviousTrigger && focusScope) {
        const opener = consumeNativePopupMouseOpener(focusScope.current, anchor);
        if (opener || !wasOpen.current) previousFocus.current = opener;
      } else if (!wasOpen.current) {
        const opening = store.context.openEvent;
        previousFocus.current = opening && restorePreviousTrigger
          ? getNativeFocusTarget(nativeMouseTriggerFallback.get(opening)) : null;
      }
    }
    if (restorePreviousTrigger && !programmatic) {
      const trigger = getNativeFocusTarget(anchor);
      if (trigger) previousTriggerByStore.set(store, trigger);
    }
    returnTarget.current = anchor;
    if (element || !wasOpen.current) {
      returnPopup.current = getNativeFocusTarget(element);
    }
    preferPreviousFocus.current = programmatic;
    wasModal.current = modal;
  }, [anchor, disabled, element, focusScope, modal, open, openInteractionType, restoreItemTrigger, restorePreviousTrigger, store]);

React.useLayoutEffect(() => {
    if (open && !disabled) {
      if (!wasOpen.current) {
        wasOpen.current = true;
        focusCycle.current += 1;
        closeType.current = "touch";
        mouseClosePress.current = false;
        focusOutKind.current = null;
        contextMenuTabPopup.current = null;
        closedFromMouseLeave.current = false;
        outsidePressTarget.current = null;
      }
      // Accessibility services may return their cursor to the trigger before the next frame.
      const openingEvent = store.context.openEvent;
      if (openingEvent && "actionName" in openingEvent && openingEvent.actionName === "activate") {
        let canceled = false;
        queueMicrotask(() => {
          if (!canceled && store.select("open")) runInitialFocus(true);
        });
        return () => { canceled = true; };
      }
      const interactions = focusScope?.current.interactions;
      const focused = TextInput.State.currentlyFocusedInput() ?? focusScope?.current.focused;
      let frame = requestAnimationFrame(() => {
        if (!store.select("open")) return;
        runInitialFocus(false, (popup, target, candidates) => {
          // A newly mounted TextInput can become first responder before its
          // focus event reaches JavaScript. Wait for native mount and dispatch.
          function focusDiscoveredEditor() {
            const current = TextInput.State.currentlyFocusedInput() ?? focusScope?.current.focused;
            const owner = getNativeDismissalStore();
            if (store.select("open") && (!owner || owner === store) &&
                focusScope?.current.interactions === interactions &&
                !(current && (current !== focused || popup.contains?.(current))) &&
                firstNativePopupInitialFocus(candidates, popup) === target) {
              focusNativeOverlayTarget(target);
            }
          }
          frame = requestAnimationFrame(() => {
            frame = requestAnimationFrame(focusDiscoveredEditor);
          });
        });
      });
      return () => cancelAnimationFrame(frame);
    }
    if (!open) {
      restoreAfterClose();
    }
    return undefined;
  }, [disabled, focusScope, initialFocusCandidates, open, restoreAfterClose, runInitialFocus, store]);`,
        );
        body.remove(
          "const floating",
          "const storeContext",
          "const { events",
          "const ignoreInitialFocus",
          "const isUntrappedTypeableCombobox",
          "const initialFocusRef",
          "const returnFocusRef",
          "const explicitReturnFocusRef",
          "const openInteractionTypeRef",
          "const openRef",
          "const tree",
          "const portalContext",
          "const preventReturnFocusRef",
          "const isPointerDownRef",
          "const pointerDownOutsideRef",
          "const lastFocusedTabbableRef",
          "const closeTypeRef",
          "const lastInteractionTypeRef",
          "const beforeGuardRef",
          "const afterGuardRef",
          "const mergedBeforeGuardRef",
          "const mergedAfterGuardRef",
          "const blurTimeout",
          "const pointerDownTimeout",
          "const restoreFocusFrame",
          "const isInsidePortal",
          "const floatingFocusElement",
          "const getTabbableContent",
          "const getResolvedInsideElements",
          "React . useEffect ( ( ) => { if ( disabled || ! modal",
          "React . useEffect ( ( ) => { if ( disabled || ! open",
          "React . useEffect ( ( ) => { if ( disabled || ! closeOnFocusOut",
          "React . useEffect ( ( ) => { if ( disabled || ! floating",
          "useIsoLayoutEffect ( ( ) => { if ( ! open",
          "const pendingReturnFocusRef",
          "useIsoLayoutEffect ( ( ) => { if ( disabled || ! floatingFocusElement ) { pendingReturnFocusRef",
          "useIsoLayoutEffect ( ( ) => { if ( ! platform",
          "useIsoLayoutEffect ( ( ) => { if ( disabled || ! portalContext",
          "useIsoLayoutEffect ( ( ) => { if ( disabled || ! floatingFocusElement ) { return",
          "const shouldRenderGuards",
        );
        body.replace(
          "return",
          "return <>{emptyModalView && emptyModalView.props.tabIndex !== -1 ? React.cloneElement(emptyModalView, { focusable: true }) : children}</>;",
        );
      }
    });
  },
});

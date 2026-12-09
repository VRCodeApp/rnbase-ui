import type { Edit } from "#patch";
import type { Node } from "#patch";
import { definePatch } from "#patch";

import { createMenusEdits } from "#menus";
const menuTrigger = "menu/trigger/MenuTrigger.tsx";
const boundsCheck = "isMouseWithinBounds(mouseEvent, triggerRef.current)";
const releaseCheck = `(press &&
      mouseEvent.button === 0 &&
      mouseEvent.clientX === press.x &&
      mouseEvent.clientY === press.y) ||
      ${boundsCheck}`;
const originalListener = "doc.addEventListener('mouseup', handleDocumentMouseUp, { once: true })";
const pressListener = `doc.addEventListener(
          'mouseup',
          (mouseEvent) => handleDocumentMouseUp(mouseEvent, press),
          { once: true },
        )`;

function patchMenuTriggerRelease(root: Node, file: string, edits: Edit[]) {
  if (file !== menuTrigger) return;

  function select(scope: Node, pattern: string, description: string) {
    const [match, duplicate] = scope.findAll({ rule: { pattern } });
    if (!match || duplicate) {
      throw new Error(`Menu release patch drift in ${file}: expected one ${description}`);
    }
    return match;
  }

  const handler = select(
    root,
    "const handleDocumentMouseUp = useStableCallback(($$$PARAMETERS) => { $$$STATEMENTS });",
    "mouseup handler",
  );
  const callback = select(handler, "($$$PARAMETERS) => { $$$STATEMENTS }", "mouseup callback");
  const press = select(
    root,
    "(event: React.MouseEvent) => { $$$BEFORE const doc = ownerDocument(event.currentTarget); $$$AFTER }",
    "mousedown handler",
  );

  if (press.find({ rule: { pattern: pressListener } })) {
    select(handler, `if (${releaseCheck}) { return; }`, "stationary release guard");
    return;
  }

  const bounds = select(handler, `if (${boundsCheck}) { return; }`, "current trigger bounds check");
  const listener = select(press, originalListener, "mousedown mouseup listener");
  const parameters = callback.field("parameters");
  if (
    !parameters ||
    !callback.matches({ rule: { pattern: "(mouseEvent: MouseEvent) => { $$$STATEMENTS }" } })
  ) {
    throw new Error(`Menu release patch drift in ${file}: expected the mouseup event parameter`);
  }

  // Opening can move the trigger below a stationary pointer. Cancel only a real drag
  // away from the trigger; a mouseup after hover opening still uses the original bounds.
  const condition = bounds.field("condition");
  if (!condition) {
    throw new Error(`Menu release patch drift in ${file}: expected the mouseup bounds condition`);
  }
  edits.push(
    parameters.replace("(mouseEvent: MouseEvent, press?: { x: number; y: number })"),
    condition.replace(`(${releaseCheck})`),
    listener.replace(
      `const press = { x: event.clientX, y: event.clientY };\n        ${pressListener}`,
    ),
  );
}
export default definePatch({
  shared(root, file, context) {
    patchMenuTriggerRelease(root, file, context.edits);
  },
  native: (root, file) => {
    const {
      edits,
      kind,
      find,
      replace,
      importFrom,
      removeImports,
      after,
      effect,
      variable,
      prop,
      removeProperty,
    } = createMenusEdits(root, file);
    after(
      importFrom("../../internals/useRenderElement"),
      `
import { NativeHardwareMenuTrigger } from '../../internals/NativeHardwareKeyScope.native';
import { useNativePortalTouchScrollLock } from '../../utils/popups/portal/NativePortalHost.native';
import { createNullMenuStore } from '../store/MenuStore';
import { menuOpeningKeys } from '../utils/nativeMenuHardware.native';
import { useNativeMenuHoverRelease, useNativeMenuPressCancellation } from '../utils/useNativeMenuOpenMethod.native';

const inactiveTriggerStore = createNullMenuStore();`,
    );
    replace(
      "useButton({ disabled, native: nativeButton })",
      "useButton({ disabled, native: nativeButton, androidStockSpaceClick: nativeButton && !render ? 'non-composite' : undefined })",
    );
    after(
      find("const isOpenedByThisTrigger = store.useState('isOpenedByTrigger', thisTriggerId);"),
      `
  const filterStore = store.context.virtualFocusRef ? store : inactiveTriggerStore;
  const filterOpen = filterStore.useState('open');`,
    );
    replace(
      "return <React.Fragment key={thisTriggerId}>{element}</React.Fragment>;",
      `return <NativeHardwareMenuTrigger
    key={thisTriggerId}
    targetRef={triggerElementRef}
    imperativeFocus={!disabled}
    filterTrigger={Boolean(isOpenedByThisTrigger && store.context.virtualFocusRef && !disabled && !isInMenubar)}
    keys={disabled ? [] : filterOpen
      ? isOpenedByThisTrigger ? ['Escape'] : []
      : menuOpeningKeys(rootContext?.orientation ?? 'vertical')}
    onKeyDown={(element?.props as React.HTMLAttributes<HTMLElement> | undefined)?.onKeyDown}
  >{element}</NativeHardwareMenuTrigger>;`,
    );
    removeImports(
      "@base-ui/utils/owner",
      "@base-ui/utils/shadowDom",
      "@base-ui/utils/useStableCallback",
      "../../utils/popups/interactions/safePolygon",
      "../../utils/getPseudoElementBounds",
      "../utils/findRootOwnerId",
      "../../utils/popups/useTriggerFocusGuards",
      "./useMixedToggleClickHandler",
      "../../utils/popups/focus/FocusGuard",
      "../utils/menuTreeEvents",
    );
    edits.push(variable("handleDocumentMouseUp").replace(""));
    edits.push(effect("React.useEffect", "doc.addEventListener('mouseup', $$$ARGS)").replace(""));
    replace("const allowMouseUpTriggerTimeout = useTimeout();");
    replace(
      "const triggerRef = React.useRef<HTMLElement | null>(null);",
      "useNativeMenuHoverRelease(store, isOpenedByThisTrigger, triggerElementRef);",
    );
    after(
      importFrom("../../internals/reasons"),
      "\nimport { createChangeEventDetails } from '../../internals/createBaseUIEventDetails';\nimport { resolveRenderedId } from '../../internals/resolveRenderedId';",
    );
    after(
      variable("thisTriggerId"),
      `
  const renderedTriggerId = resolveRenderedId(componentProps, thisTriggerId);
  const nativeTriggerLabel = React.useMemo(
    () => ({ owner: thisTriggerId, id: renderedTriggerId }),
    [thisTriggerId, renderedTriggerId],
  );`,
    );
    const forwardedData = find("useTriggerDataForwarding($ID, $REF, $STORE, $DATA)").getMatch(
      "DATA",
    )!;
    after(
      forwardedData.children().find((child) => child.is("{"))!,
      "\n      nativeTriggerLabel,",
    );
    replace(
      "[triggerRef, forwardedRef, buttonRef, registerTrigger, triggerElementRef]",
      "[forwardedRef, buttonRef, registerTrigger, triggerElementRef]",
    );
    replace(
      "const { handlePreFocusGuardFocus, handleFocusTargetFocus } = useTriggerFocusGuards($$$ARGS);",
    );
    edits.push(variable("mixedToggleHandlers").replace(""));
    const mixed = kind(
      "identifier",
      (node) => node.text() === "mixedToggleHandlers" && node.parent()?.is("array") === true,
      "mixed toggle props",
    );
    removeProperty(mixed);
    removeProperty(
      kind(
        "pair",
        (node) =>
          node.field("key").text() === "onMouseDown" &&
          node
            .field("value")
            .find({ rule: { pattern: "allowMouseUpTriggerTimeout.start($$$ARGS)" } }) !== null,
        "mouseup timeout handler",
      ),
    );
    removeProperty(prop("handleClose", "safePolygon($$$ARGS)"));
    // Menu's held mouse path already opens on down and consumes the opening click.
    edits.push(
      prop("event", "isOpenedByThisTrigger && isInMenubar ? 'click' : 'mousedown'")
        .field("value")
        .replace("'click'"),
    );
    after(
      variable("triggerElementRef"),
      `\n  const hoverReentry = React.useRef<{ event: Event | undefined; time: number } | null>(null);`,
    );
    after(
      prop("mouseOnly", "true"),
      `, cancelOpenOnDroppedClose: true,
        crossesGap: true,
        preserveHoverOwnerOnHandoff: true,
        reopenWhileEnding: true,
        onHoverReenter() {
          hoverReentry.current = { event: store.context.openEvent, time: Date.now() };
        }`,
    );
    after(
      prop("stickIfOpen", "parent.type === undefined ? stickIfOpen : false"),
      `, triggerElementRef`,
    );
    replace(
      "parent.type === undefined ? stickIfOpen : false",
      `parent.type === undefined ? () => {
        const reentry = hoverReentry.current;
        return stickIfOpen || (
          reentry !== null && reentry.event === store.context.openEvent &&
          Date.now() - reentry.time < PATIENT_CLICK_THRESHOLD
        );
      } : false`,
    );
    replace(
      "useFocus(store, { enabled: !disabled && parentMenubarHasSubmenuOpen })",
      "useFocus(store, { enabled: !disabled && parentMenubarHasSubmenuOpen, triggerElementRef, deferBlur: isInMenubar })",
    );
    replace(
      "const localInteractionProps = React.useMemo($$$ARGS);",
      `const { trackPointerPress, allowsClick } = useNativeMenuPressCancellation(store, parent.type === undefined, disabled);
  const localInteractionProps = React.useMemo(
    () => mergeProps(focus.reference, click.reference && {
      ...click.reference,
      onClick(event: React.MouseEvent) {
        if (allowsClick(event)) click.reference?.onClick?.(event);
      },
    }),
    [allowsClick, click.reference, focus.reference],
  );`,
    );
    const triggerProps = find("const props = [$$$PROPS];").find({
      rule: { kind: "array" },
    })!;
    after(
      find("const parent = useMenuParent();"),
      `
    const touchStore = isOpenedByThisTrigger ? store : inactiveTriggerStore;
  const hasTriggerCutout = touchStore.useState('parent').type === undefined;
  const modal = touchStore.useState('modal');
  const openMethod = touchStore.useState('openMethod');
  const openReason = touchStore.useState('lastOpenChangeReason');
  const activeTrigger = touchStore.useState('activeTriggerElement');
  const positioner = touchStore.useState('positionerElement');
  const touchScrollLockProps = useNativePortalTouchScrollLock(
    store,
    isOpenedByThisTrigger && hasTriggerCutout && modal &&
      openMethod === 'touch' && openReason !== REASONS.triggerHover,
    activeTrigger,
    positioner,
  );`,
    );
    for (const part of triggerProps.children()) {
      if (part.text() === "getButtonProps")
        after(part, ", trackPointerPress, touchScrollLockProps");
      if (["rootTriggerProps", "filterTriggerProps"].includes(part.text())) {
        const name = part.text();
        edits.push(
          part.replace(
            `disabled ? { ...${name}, onKeyDown: undefined, onKeyUp: undefined } : ${name}`,
          ),
        );
      }
    }
    const composite = kind(
      "jsx_self_closing_element",
      (node) => node.field("name")?.text() === "CompositeItem",
      "menubar trigger item",
    );
    after(
      composite.field("name")!,
      ` metadata={{
          disabled,
          active: isOpenedByThisTrigger,
          onNavigationFocus: (event: React.KeyboardEvent) => {
            const trigger = triggerElementRef.current;
            if (parent.context.hasSubmenuOpen && trigger && !disabled && !isOpenedByThisTrigger) {
              store.setOpen(true, createChangeEventDetails(REASONS.triggerFocus, event.nativeEvent, trigger));
            }
          },
        }}`,
    );
    const focusGuards = kind(
      "if_statement",
      (node) =>
        node.field("condition").matches({ rule: { pattern: "(isOpenedByThisTrigger)" } }) &&
        node.field("consequence").find({ rule: { pattern: "<FocusGuard $$$ATTRS />" } }) !== null,
      "trigger focus guards",
    );
    edits.push(focusGuards.replace(""));
    return root.commitEdits(edits);
  },
});

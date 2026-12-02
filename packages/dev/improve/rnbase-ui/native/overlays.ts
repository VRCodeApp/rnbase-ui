import type { Edit, NamedKinds, SgNode } from "@codemod.com/jssg-types/main";
import type TSX from "@codemod.com/jssg-types/langs/tsx";
import { propertyName } from "#property-name";

type Node = SgNode<TSX>;

const portals: Record<string, { modal?: string; hook?: string }> = {
  "dialog/portal/DialogPortal.native.tsx": { modal: "modal === true" },
  "popover/portal/PopoverPortal.native.tsx": {
    modal: "modal === true && openReason !== 'trigger-hover'",
    hook: "const modal = store.useState('modal'); const openReason = store.useState('openChangeReason');",
  },
  "preview-card/portal/PreviewCardPortal.native.tsx": {},
  "tooltip/portal/TooltipPortal.native.tsx": {},
};

const backdropTargets = [
  "dialog/backdrop/DialogBackdrop.tsx",
  "drawer/backdrop/DrawerBackdrop.tsx",
  "popover/backdrop/PopoverBackdrop.tsx",
  "preview-card/backdrop/PreviewCardBackdrop.tsx",
];

const popupViewports: Record<string, string | undefined> = {
  "menu/viewport/MenuViewport.native.tsx": "MenuViewportProps",
  "popover/viewport/PopoverViewport.native.tsx": "PopoverViewportProps",
  "preview-card/viewport/PreviewCardViewport.native.tsx": "PreviewCardViewportProps",
  "tooltip/viewport/TooltipViewport.native.tsx": "TooltipViewportProps",
};

export const overlayPatchTargets = [
  ...Object.keys(portals).map((file) => file.replace(".native.", ".")),
  ...backdropTargets,
  "dialog/root/useDialogRoot.ts",
  "dialog/store/DialogStore.ts",
  "dialog/trigger/DialogTrigger.tsx",
  "dialog/title/DialogTitle.tsx",
  "dialog/description/DialogDescription.tsx",
  "dialog/popup/DialogPopup.tsx",
  "drawer/root/DrawerRoot.tsx",
  "drawer/root/useDrawerSnapPoints.ts",
  "drawer/indent/DrawerIndent.tsx",
  "popover/trigger/PopoverTrigger.tsx",
  "popover/popup/PopoverPopup.tsx",
  "preview-card/trigger/PreviewCardTrigger.tsx",
  "preview-card/popup/PreviewCardPopup.tsx",
  "tooltip/trigger/TooltipTrigger.tsx",
  "tooltip/popup/TooltipPopup.tsx",
  "utils/popups/popupHandle.ts",
  "utils/popups/popupPositioner.ts",
  "utils/popups/popupRoot.tsx",
  "utils/popups/store.ts",
  "utils/popups/viewport/usePopupViewport.tsx",
  ...Object.keys(popupViewports).map((file) => file.replace(".native.", ".")),
] as const;

export function patchOverlays(root: Node, file: string): string | undefined {
  if (!/\.native\.tsx?$/.test(file)) {
    return undefined;
  }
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
      (node) => node.field("name").text() === name,
      name,
    ).field("body");
    const start = body.range().start.index + 1;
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
      (node) => node.field("source").text().slice(1, -1) === from,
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
        propertyName(node.field("key")) === key &&
        node.field("value").matches({ rule: { pattern: value } }),
      `property ${key} with value ${value}`,
    );
  }
  function callOptions(name: string) {
    const options = value(name)
      .field("arguments")
      .children()
      .find((node) => node.is("object"));
    if (!options) {
      throw new Error("Native overlay patch drift in " + file + ": missing options for " + name);
    }
    return options;
  }

  if (file === "utils/popups/popupRoot.native.tsx") {
    addAfter(
      importFrom("@base-ui/utils/useIsoLayoutEffect"),
      "\nimport { useNativeOverlayFocusOwner } from './focus/NativeOverlayFocusContext.native';",
    );
    const sync = findKind(
      "function_declaration",
      (node) => node.field("name")?.text() === "usePopupRootSync",
      "usePopupRootSync function",
    );
    const start = sync.field("body").range().start.index + 1;
    edits.push({
      startPos: start,
      endPos: start,
      insertedText: "\n  useNativeOverlayFocusOwner(store, open);",
    });
  }

  const portal = portals[file];
  if (portal) {
    if (portal.hook) {
      addAfter(one("const mounted = store.useState('mounted');"), "\n  " + portal.hook);
    }
    const opening = findOne(
      root
        .findAll({
          rule: { any: [{ kind: "jsx_opening_element" }, { kind: "jsx_self_closing_element" }] },
        })
        .filter((node) =>
          ["FloatingPortal", "FloatingPortalLite"].includes(node.field("name")?.text() ?? ""),
        ),
      "floating portal element",
    );
    addAfter(
      opening.field("name"),
      " store={store} hidden={!mounted}" +
        (portal.modal ? " modal={" + portal.modal + "} trapFocus={modal === 'trap-focus'}" : ""),
    );
  }
  if (portal) {
    addAfter(
      importFrom("react"),
      "\nimport type { NativePortalContainer, PortalContextBridge } from '../../utils/popups/portal/NativePortalHost.native';",
    );
    const container = findKind(
      "property_signature",
      (node) => node.field("name").text() === "container",
      "portal container type",
    );
    edits.push(
      container.replace(
        "container?: NativePortalContainer | undefined;\n  contextBridge?: PortalContextBridge | undefined",
      ),
    );
    const docs = container.prev();
    if (docs?.is("comment")) {
      edits.push(
        docs.replace("/** The mounted PortalHost destination. Defaults to the nearest host. */"),
      );
    }
  }

  if (file === "dialog/root/useDialogRoot.native.ts") {
    for (const source of [
      "@floating-ui/utils/dom",
      "@base-ui/utils/useScrollLock",
      "@base-ui/utils/shadowDom",
    ]) {
      removeImport(source);
    }
    edits.push(
      callOptions("dismiss").replace(
        "{" +
          "backdropOnly: modal === true," +
          "outsidePress: () => isTopmost && !disablePointerDismissal && store.context.outsidePressEnabledRef.current," +
          "escapeKey: isTopmost," +
          "}",
      ),
    );
    replace("useScrollLock(open && modal === true, popupElement);", "");
    replace("const popupElement = store.useState('popupElement');", "");
  }

  if (file === "utils/popups/popupHandle.native.ts") {
    addParameter(
      findKind(
        "method_signature",
        (node) => node.field("name")?.text() === "setOpen",
        "handle store setOpen signature",
      ),
      "registeredTriggerId?: string",
    );
    // During root attachment the handle can resolve the element in another store's registry.
    // Carry that registry's ID into the open request because native refs don't expose a DOM id.
    replace(
      "attachedStore.setOpen(true, createChangeEventDetails(REASONS.imperativeAction, undefined, triggerElement))",
      `attachedStore.setOpen(
        true,
        createChangeEventDetails(REASONS.imperativeAction, undefined, triggerElement),
        triggerElement ? triggerId ?? undefined : undefined,
      )`,
    );
  }

  if (file === "utils/popups/store.native.ts") {
    const popupElement = findKind(
      "property_signature",
      (node) => node.field("name").text() === "popupElement",
      "popup element state",
    );
    edits.push(
      popupElement.replace(
        popupElement.text() +
          ";\n  /** Explicit ID registered by the rendered native popup. */\n  renderedPopupId: string | undefined",
      ),
    );
    const initialPopupElement = pair("popupElement", "null");
    edits.push(initialPopupElement.replace("popupElement: null,\n    renderedPopupId: undefined"));
    replace(
      "state.popupElement?.id ?? state.defaultPopupId",
      "state.renderedPopupId ?? state.popupElement?.id ?? state.defaultPopupId",
    );
    addParameter(
      findKind(
        "function_declaration",
        (node) => node.field("name")?.text() === "createPopupOpenState",
        "createPopupOpenState",
      ),
      "registeredTriggerId?: string",
    );
    addParameter(
      findKind(
        "public_field_definition",
        (node) =>
          node.field("name").text() === "setOpen" &&
          node.field("value")?.is("arrow_function") === true,
        "popup store setOpen implementation",
      ).field("value"),
      "registeredTriggerId?: string",
    );
    addAfter(
      one("const details = eventDetails as ChangeEventDetails;"),
      "\n    const requestedTrigger = details.trigger;",
    );
    replace(
      "const triggerId = trigger?.id ?? null;",
      "const triggerId = registeredTriggerId ?? trigger?.id ?? null;",
    );
    replace(
      "createPopupOpenState(this.state, nextOpen, details.trigger, preventUnmountOnClose)",
      `createPopupOpenState(
        this.state,
        nextOpen,
        details.trigger,
        preventUnmountOnClose,
        (details.trigger === requestedTrigger ? registeredTriggerId : undefined) ??
          Array.from(this.context.triggerElements.entries()).find(([, node]) => node === details.trigger)?.[0],
      )`,
    );
    replace(
      "closeTrigger?.isConnected ? closeTrigger : undefined",
      `closeTrigger &&
        (closeTrigger.isConnected ??
          (this.context.triggerElements.hasElement(closeTrigger) ||
            (!this.anchorsToActiveTrigger() && this.state.anchorElement === closeTrigger)))
          ? closeTrigger
          : undefined`,
    );
    replace(
      "if (activeTriggerId == null) { return undefined; }",
      `if (activeTriggerId == null) {
        // A value popup has a single anchor and no DOM id on its native ref.
        return this.anchorsToActiveTrigger() ? undefined : activeTriggerElementSelector(this.state);
      }`,
    );
  }

  if (file === "utils/popups/popupPositioner.native.ts") {
    addAfter(
      importFrom("../../internals/constants"),
      "\nimport { mergeProps } from '../../merge-props';",
    );
    edits.push(
      pair("props", "elementProps").replace(
        "props: mergeProps(elementProps, { onLayout: positioning.onLayout, collapsable: false, pointerEvents: (options.inert ?? !open) ? 'none' : 'box-none' })",
      ),
    );
  }

  const viewportProps = popupViewports[file];
  if (viewportProps || file === "utils/popups/viewport/usePopupViewport.native.tsx") {
    const parameters = findKind(
      "interface_declaration",
      (node) => node.field("name").text() === (viewportProps ?? "UsePopupViewportParameters"),
      "viewport props interface",
    );
    const bodyStart = parameters.field("body").range().start.index + 1;
    edits.push({
      startPos: bodyStart,
      endPos: bodyStart,
      insertedText:
        "\n  /** Crossfade duration in milliseconds when switching triggers. Defaults to 0. */\n" +
        "  transitionDuration?: number | undefined;",
    });
  }
  if (viewportProps) {
    replace(
      "const { render, className, style, children, ...elementProps } = componentProps;",
      "const { render, className, style, children, transitionDuration, ...elementProps } = componentProps;",
    );
    const options = findOne(
      one("usePopupViewport($OPTIONS)")
        .field("arguments")
        .children()
        .filter((node) => node.is("object")),
      "viewport hook options",
    );
    const optionsStart = options.range().start.index + 1;
    edits.push({
      startPos: optionsStart,
      endPos: optionsStart,
      insertedText: "\n    transitionDuration,",
    });
  }

  if (file === "utils/popups/viewport/usePopupViewport.native.tsx") {
    const hook = findKind(
      "function_declaration",
      (node) => node.field("name").text() === "usePopupViewport",
      "usePopupViewport declaration",
    );
    edits.push(
      hook
        .field("body")
        .replace("{ return useNativePopupViewport(parameters, getActivationDirection); }"),
    );
    addAfter(
      importFrom("./CommonViewportDataAttributes"),
      "\nimport { useNativePopupViewport } from './useNativePopupViewport.native';",
    );
    for (const source of [
      "react-dom",
      "@base-ui/utils/inertValue",
      "@base-ui/utils/useAnimationFrame",
      "@base-ui/utils/usePreviousValue",
      "@base-ui/utils/useIsoLayoutEffect",
      "@base-ui/utils/useStableCallback",
      "@base-ui/utils/owner",
      "@floating-ui/react-dom",
      "../../../internals/useAnimationsFinished",
      "./usePopupAutoResize",
      "../../../direction-provider",
      "../positioning/adaptiveOriginMiddleware",
      "./CommonPopupCssVars",
    ]) {
      removeImport(source);
    }
    const contentKey = findKind(
      "function_declaration",
      (node) => node.field("name").text() === "usePopupContentKey",
      "usePopupContentKey declaration",
    );
    const docs = contentKey.prev();
    if (docs?.is("comment")) {
      edits.push(docs.replace(""));
    }
    edits.push(contentKey.replace(""));
  }

  if (file === "dialog/trigger/DialogTrigger.native.tsx") {
    replace("useClick(store)", "useClick(store, { triggerElementRef })");
  }
  if (file === "dialog/store/DialogStore.native.ts") {
    addAfter(
      importFrom("../root/DialogRoot"),
      "\nimport type { NativeDialogLabel } from '../utils/useNativeDialogLabel.native';",
    );
    const titleId = findKind(
      "property_signature",
      (node) => node.field("name")?.text() === "titleElementId",
      "dialog title ID state",
    );
    addAfter(
      titleId,
      ";\n  nativeTitle: NativeDialogLabel | undefined;\n  nativeDescription: NativeDialogLabel | undefined",
    );
    edits.push(
      pair("titleElementId", "undefined").replace(
        "titleElementId: undefined,\n    nativeTitle: undefined,\n    nativeDescription: undefined",
      ),
      pair("titleElementId", "(state: State<unknown>) => state.titleElementId").replace(
        "titleElementId: (state: State<unknown>) => state.titleElementId,\n" +
          "  nativeTitle: (state: State<unknown>) => state.nativeTitle,\n" +
          "  nativeDescription: (state: State<unknown>) => state.nativeDescription",
      ),
    );
  }
  if (
    file === "dialog/title/DialogTitle.native.tsx" ||
    file === "dialog/description/DialogDescription.native.tsx"
  ) {
    const title = file.startsWith("dialog/title/");
    addAfter(
      importFrom("../root/DialogRootContext"),
      "\nimport { useNativeDialogLabel } from '../utils/useNativeDialogLabel.native';",
    );
    const original = findKind(
      "return_statement",
      (node) =>
        node.children().some((child) =>
          child.matches({
            rule: {
              pattern: `useRenderElement('${title ? "h2" : "p"}', componentProps, {
          ref: forwardedRef, props: [{ id }, elementProps],
        })`,
            },
          }),
        ),
      "dialog label render",
    );
    const returnKeyword = original.children().find((node) => node.is("return"))!;
    edits.push(returnKeyword.replace("const element ="));
    addAfter(
      original,
      `\n  useNativeDialogLabel(store, '${title ? "nativeTitle" : "nativeDescription"}', id, element);\n  return element;`,
    );
  }
  if (file === "popover/trigger/PopoverTrigger.native.tsx") {
    replace(
      "useClick(store, { stickIfOpen: getStickIfOpen })",
      "useClick(store, { stickIfOpen: getStickIfOpen, triggerElementRef })",
    );
    const openMethod = one("useOpenMethodTriggerProps(() => store.select('open'), $SET_METHOD)");
    addAfter(openMethod.getMatch("SET_METHOD")!, ", true");
    removeImport("../../utils/popups/useTriggerFocusGuards");
    removeImport("../../utils/popups/focus/FocusGuard");
    replace("const hasFocusGuards = store.useState('hasTriggerFocusGuards', thisTriggerId);", "");
    replace(
      "const { handlePreFocusGuardFocus, handleFocusTargetFocus } = useTriggerFocusGuards($$$ARGS);",
      "",
    );
    replace("if (hasFocusGuards) { $$$BODY }", "");
  }
  if (
    file === "preview-card/trigger/PreviewCardTrigger.native.tsx" ||
    file === "tooltip/trigger/TooltipTrigger.native.tsx"
  ) {
    const options = callOptions("hoverProps");
    const openBrace = options.children().find((node) => node.is("{"))!;
    addAfter(
      openBrace,
      file.startsWith("tooltip/")
        ? " longPress: true, tooltip: { closeOnClick },"
        : " longPress: true,",
    );
    if (file.startsWith("tooltip/")) {
      removeImport("@floating-ui/utils/dom");
      removeImport("@base-ui/utils/shadowDom");
      addAfter(
        importFrom("./TooltipTriggerDataAttributes"),
        "\nimport { closestNativeTooltipTrigger, containsNativeTooltipTarget as contains, getNativeTooltipTarget as getTargetElement, useNativeTooltipTriggerRegistration } from './nativeTooltipTargets.native';",
      );
      edits.push(
        findKind(
          "function_declaration",
          (node) => node.field("name").text() === "getTargetElement",
          "browser target helper",
        ).replace(""),
      );
      replace(
        "closest(target, `[${TOOLTIP_TRIGGER_IDENTIFIER}]`)",
        "closestNativeTooltipTrigger(target)",
      );
      replace(
        "getTargetElement(event.nativeEvent)",
        "getTargetElement(event.target ? event : event.nativeEvent)",
      );
      addAfter(
        one("const disabled = disabledProp || rootDisabled;"),
        "\n  const registerNativeTrigger = useNativeTooltipTriggerRegistration(disabled);",
      );
      edits.push(
        pair("ref", "[forwardedRef, registerTrigger, triggerElementRef]").replace(
          "ref: [forwardedRef, registerTrigger, triggerElementRef, registerNativeTrigger]",
        ),
      );
      replace(
        "useFocus(store, { enabled: !disabled })",
        "useFocus(store, { enabled: !disabled, triggerElementRef })",
      );
      edits.push(
        pair("id", "thisTriggerId").replace(
          "id: thisTriggerId, disabled, delayLongPress: Math.max(450, getOpenDelay())",
        ),
      );
    } else {
      replace(
        "useFocus(store, { delay: delayWithDefault })",
        "useFocus(store, { delay: delayWithDefault, triggerElementRef })",
      );
      replace(
        "{ id: thisTriggerId }",
        "{ id: thisTriggerId, role: 'link', focusable: true, delayLongPress: Math.max(450, delayWithDefault) }",
      );
    }
  }

  if (
    file === "dialog/popup/DialogPopup.native.tsx" ||
    file === "popover/popup/PopoverPopup.native.tsx"
  ) {
    addAfter(
      importFrom("../../internals/useRenderElement"),
      "\nimport { useRenderedId } from '../../internals/resolveRenderedId';",
    );
    addAfter(
      one("const defaultPopupId = store.useState('defaultPopupId');"),
      `
  const setRenderedPopupId = store.useStateSetter('renderedPopupId');
  const [id, registerIdRef] = useRenderedId({ id: idProp, render }, defaultPopupId, setRenderedPopupId);`,
    );
    edits.push(pair("id", "idProp ?? defaultPopupId").replace("id"));
    replace(
      "[forwardedRef, store.context.popupRef, setPopupElement]",
      "[forwardedRef, store.context.popupRef, setPopupElement, registerIdRef]",
    );
    const key = file.startsWith("dialog/") ? "titleElementId" : "titleId";
    edits.push(
      pair("aria-labelledby", key).replace(
        "'aria-modal': open && modal !== false, 'aria-labelledby': " + key,
      ),
    );
    addAfter(
      importFrom("../../utils/popups/focus/FloatingFocusManager"),
      "\nimport type { NativeOverlayFocus } from '../../utils/popups/focus/FloatingFocusManager.native';",
    );
    for (const prop of ["initialFocus", "finalFocus"]) {
      const typedProp = findKind(
        "property_signature",
        (node) => node.field("name").text() === prop,
        prop,
      );
      edits.push(typedProp.replace(prop + "?: NativeOverlayFocus | undefined"));
    }
  }
  if (file === "dialog/popup/DialogPopup.native.tsx") {
    addAfter(
      one("const titleElementId = store.useState('titleElementId');"),
      `
  const nativeTitle = store.useState('nativeTitle');
  const nativeDescription = store.useState('nativeDescription');
  const labelledBy = Object.hasOwn(elementProps, 'aria-labelledby')
    ? elementProps['aria-labelledby']
    : titleElementId;
  const describedBy = Object.hasOwn(elementProps, 'aria-describedby')
    ? elementProps['aria-describedby']
    : descriptionElementId;`,
    );
    edits.push(
      pair("aria-describedby", "descriptionElementId").replace(
        `'aria-describedby': descriptionElementId,
        // iOS does not resolve the ID references. Label the container while leaving its children
        // individually accessible.
        accessibilityLabel: nativeTitle?.id === labelledBy ? nativeTitle?.text : undefined,
        accessibilityHint: nativeDescription?.id === describedBy ? nativeDescription?.text : undefined`,
      ),
    );
  }
  if (file === "popover/popup/PopoverPopup.native.tsx") {
    removeImport("@floating-ui/utils/dom");
    replace(
      "isHTMLElement(activeTriggerElement) ? activeTriggerElement : undefined",
      "activeTriggerElement ?? undefined",
    );
  }
  if (
    file === "popover/popup/PopoverPopup.native.tsx" ||
    file === "tooltip/popup/TooltipPopup.native.tsx" ||
    file === "preview-card/popup/PreviewCardPopup.native.tsx"
  ) {
    const hover = one("useHoverPopupInteraction(store, $$$ARGS);");
    edits.push(hover.replace("const nativeHoverProps = " + hover.text()));
    const popupProps = findKind(
      "identifier",
      (node) => node.text() === "popupProps" && node.parent()?.is("array"),
      "rendered popup props",
    );
    edits.push(popupProps.replace("popupProps, nativeHoverProps"));
  }

  if (backdropTargets.includes(file.replace(".native.", "."))) {
    addAfter(
      importFrom("../../internals/useRenderElement"),
      "\nimport { NativeBackdropStyle, useNativeBackdropProps } from '../../utils/popups/InternalBackdrop.native';",
    );
    addAfter(
      one("const open = store.useState('open');"),
      "\n  const backdropProps = useNativeBackdropProps(store);",
    );
    edits.push(
      findKind(
        "pair",
        (node) => {
          const value = node.field("value");
          const object = value.is("as_expression")
            ? value.children().find((child) => child.is("object"))
            : value;
          return (
            node.field("key").text() === "style" &&
            !!object
              ?.children()
              .some((child) => child.is("pair") && child.field("key").text() === "WebkitUserSelect")
          );
        },
        "backdrop styles",
      ).replace(
        "style: NativeBackdropStyle, accessible: false, 'aria-hidden': true, ...(open ? backdropProps : undefined), pointerEvents: open ? 'auto' : 'none'",
      ),
    );
  }

  if (file === "drawer/backdrop/DrawerBackdrop.native.tsx") {
    addAfter(
      importFrom("../../internals/useRenderElement"),
      "\nimport { useNativeDrawerBackdropState } from '../viewport/nativeDrawerBackdropState.native';",
    );
    addAfter(
      one("const store = useDialogRootContext();"),
      "\n  const { swiping, dismissed, swipeProgress, frontmostHeight } = useNativeDrawerBackdropState(store);",
    );
    addDrawerVisualStateFields("DrawerBackdropState");
    edits.push(
      value("state").replace("{ open, transitionStatus, swipeProgress, frontmostHeight }"),
    );
    edits.push(
      pair("stateAttributesMapping", "popupTransitionStateMapping").replace(
        "stateAttributesMapping: { ...popupTransitionStateMapping, swipeProgress: () => null, frontmostHeight: () => null }",
      ),
    );
    addAfter(
      pair("hidden", "!mounted"),
      ",\n        'data-swiping': swiping ? '' : undefined,\n        'data-swipe-dismiss': dismissed ? '' : undefined",
    );
  }

  if (file === "drawer/indent/DrawerIndent.native.tsx") {
    for (const source of [
      "@base-ui/utils/useIsoLayoutEffect",
      "../backdrop/DrawerBackdropCssVars",
      "../popup/DrawerPopupCssVars",
    ]) {
      removeImport(source);
    }
    replace(
      "const visualStateStore = providerContext?.visualStateStore;",
      "const visualStateStore = providerContext?.visualStateStore;\n" +
        "  const { swipeProgress, frontmostHeight } = React.useSyncExternalStore(\n" +
        "    visualStateStore?.subscribe ?? subscribeToEmptyVisualState,\n" +
        "    visualStateStore?.getSnapshot ?? getEmptyVisualState,\n" +
        "  );",
    );
    addAfter(
      importFrom("../provider/DrawerProviderContext"),
      "\n\nconst emptyVisualState = { swipeProgress: 0, frontmostHeight: 0 };\n" +
        "const subscribeToEmptyVisualState = () => () => {};\n" +
        "const getEmptyVisualState = () => emptyVisualState;",
    );
    addDrawerVisualStateFields("DrawerIndentState");
    edits.push(value("state").replace("{ active, swipeProgress, frontmostHeight }"));
    const mapping = value("stateAttributesMapping");
    const mappingStart = mapping.range().start.index + 1;
    edits.push({
      startPos: mappingStart,
      endPos: mappingStart,
      insertedText: "\n  swipeProgress: () => null,\n  frontmostHeight: () => null,",
    });
    replace("const indentRef = React.useRef<HTMLDivElement | null>(null);", "");
    replace("useIsoLayoutEffect($CALLBACK, $DEPS);", "");
    edits.push(pair("ref", "[forwardedRef, indentRef]").replace("ref: forwardedRef"));
    edits.push(
      pair(
        "props",
        "[{ style: { [DrawerBackdropCssVars.swipeProgress]: $VALUE } as React.CSSProperties }, elementProps]",
      ).replace("props: elementProps"),
    );
  }

  if (file === "drawer/root/DrawerRoot.native.tsx") {
    for (const source of [
      "@base-ui/utils/addEventListener",
      "@base-ui/utils/owner",
      "@base-ui/utils/platform",
    ]) {
      removeImport(source);
    }
    const closeWatcher = one("const closeWatcher = new CloseWatcherCtor();");
    const effect = findOne(
      closeWatcher
        .ancestors()
        .filter((node) =>
          node.matches({ rule: { pattern: "React.useEffect($CALLBACK, $$$DEPS);" } }),
        ),
      "browser close watcher effect",
    );
    edits.push(effect.replace(""));
    replace("const popupElement = store.useState('popupElement');", "");
    replace("const nestedOpenDialogCount = store.useState('nestedOpenDialogCount');", "");
    replace("const isTopmost = nestedOpenDialogCount === 0;", "");
  }

  if (file === "drawer/root/useDrawerSnapPoints.native.ts") {
    addAfter(importFrom("react"), "\nimport { useWindowDimensions } from 'react-native';");
    for (const source of [
      "@floating-ui/utils/dom",
      "@base-ui/utils/useIsoLayoutEffect",
      "@base-ui/utils/useStableCallback",
      "@base-ui/utils/owner",
      "../../dialog/root/DialogRootContext",
    ]) {
      removeImport(source);
    }
    replace("const store = useDialogRootContext();", "");
    const parameters = findKind(
      "function_declaration",
      (node) => node.field("name").text() === "useDrawerSnapPoints",
      "useDrawerSnapPoints",
    ).field("parameters");
    edits.push(parameters.replace("(measuredViewportHeight = 0)"));
    replace(
      "const viewportElement = store.useState('viewportElement');",
      "const { height: windowHeight, fontScale } = useWindowDimensions(); const viewportHeight = measuredViewportHeight || windowHeight;",
    );
    replace("const [viewportHeight, setViewportHeight] = React.useState(0);", "");
    replace(
      "const [rootFontSize, setRootFontSize] = React.useState(16);",
      "const rootFontSize = 16 * fontScale;",
    );
    replace("const measureViewportHeight = $VALUE;", "");
    replace("useIsoLayoutEffect($CALLBACK, $DEPS);", "");
  }

  return edits.length ? root.commitEdits(edits) : undefined;
}

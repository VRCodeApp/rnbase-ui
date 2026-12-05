import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @base-ui/utils/isElementDisabled",
        'import { useMergedRefs } from "@base-ui/utils/useMergedRefs";',
      );
      module.replace(
        "import from @base-ui/utils/useMergedRefs",
        `import { findNodeHandle, TextInput } from "react-native";
import { focusNativeCompositeTab, focusNativeToolbarNavigation, getNativeHostDisabledState, isNativeHostLayoutHidden } from "../../../rn-host.native";
import { isNativeEventPrevented } from "../../nativeEventPrevented.native";

import type { HTMLProps } from "../../types";

import { COMPOSITE_KEYS } from "../composite";`,
      );
      module.remove(
        "import from @base-ui/utils/useIsoLayoutEffect",
        "import from @base-ui/utils/empty",
        "import from @base-ui/utils/shadowDom",
        "import from @base-ui/utils/owner",
        "import from ../../direction-context/DirectionContext",
        'import { COMPOSITE_KEYS , ARROW_DOWN , ARROW_LEFT , ARROW_RIGHT , ARROW_UP , END , HOME , MODIFIER_KEYS , findNonDisabledListIndex , getMaxListIndex , getMinListIndex , isListIndexDisabled , isIndexOutOfListBounds , isNativeInput , scrollIntoViewIfNeeded , } from "../composite" ;',
        'import type { ModifierKey } from "../composite" ;',
        "import from ../constants",
      );
      module.replace(
        "import from ../../types",
        `import type { UseCompositeRootParameters } from "./useCompositeRoot.ts";

export type { UseCompositeRootParameters } from "./useCompositeRoot.ts";

export interface NativeCompositeItemMetadata {
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  focusableWhenActive?: boolean;
  active?: boolean;
  hidden?: boolean;
  canNavigateFromInput?: (key: string, rtl: boolean) => boolean;
  onNavigationFocus?: (event: React.KeyboardEvent) => void;
  onNavigate?: (event: React.KeyboardEvent) => void;
}

const modifiers = {
  Shift: "shiftKey",
  Control: "ctrlKey",
  Alt: "altKey",
  Meta: "metaKey",
} as const;`,
      );
      module.remove("import from ./gridNavigation", "export interface UseCompositeRootParameters");
      module.signature(
        "export function useCompositeRoot",
        `export function useCompositeRoot({
  direction,
  orientation = "both",
  grid,
  loopFocus = true,
  enableHomeAndEndKeys,
  highlightedIndex: externalIndex,
  onHighlightedIndexChange: setExternalIndex,
  stopEventPropagation,
  rootRef,
  disabledIndices,
  modifierKeys = [],
  onLoop,
}: UseCompositeRootParameters) `,
      );
      {
        const body = module.body("export function useCompositeRoot");
        body.replace(
          "const { loopFocus",
          `const [internalIndex, setInternalIndex] = React.useState(0);

const highlightedIndex = externalIndex ?? internalIndex;`,
        );
        body.remove(
          "const [ internalHighlightedIndex",
          "const isGrid",
          "const rootRef",
          "const mergedRef",
        );
        body.replace(
          "const hasSetDefaultIndexRef",
          `const items = React.useRef(new Map<Element, CompositeMetadata<NativeCompositeItemMetadata>>());

const highlightedElement = React.useRef<HTMLElement | null>(null);

const focusRequest = React.useRef<{ target: HTMLElement; run: () => void } | null>(null);

const ref = useMergedRefs(rootRef);`,
        );
        body.remove("const highlightedElementRef", "const highlightedIndex");
        body.replace(
          "const onHighlightedIndexChange",
          `const onHighlightedIndexChange = useStableCallback((index: number) => {
    highlightedElement.current = elementsRef.current[index] ?? null;
    if (index !== highlightedIndex) {
      (setExternalIndex ?? setInternalIndex)(index);
    }
  });`,
        );
        body.before(
          "const onMapChange",
          `function canNavigate(element: HTMLElement | null | undefined, index: number, entering = false) {
    const item = element && items.current.get(element);
    const hostDisabled = element && getNativeHostDisabledState(element);
    return Boolean(
      element &&
      hostDisabled !== "native" &&
      !item?.hidden && !isNativeHostLayoutHidden(element) &&
      !disabledIndices?.includes(index) &&
      (item?.disabled
        ? (entering && item.active && item.focusableWhenActive) ||
          (item.focusableWhenDisabled && (!entering || disabledIndices?.length === 0))
        : hostDisabled !== "accessibility" || disabledIndices != null),
    );
  }`,
        );
        body.replace(
          "const onMapChange",
          `const onMapChange = useStableCallback(
    (map: Map<Element, CompositeMetadata<NativeCompositeItemMetadata>>) => {
      items.current = map;
      const trackedIndex = elementsRef.current.indexOf(highlightedElement.current);
      if (trackedIndex !== -1 && canNavigate(elementsRef.current[trackedIndex], trackedIndex)) {
        onHighlightedIndexChange(trackedIndex);
        return;
      }
      const active = [...map.values()].find(
        (item) => item.active && canNavigate(elementsRef.current[item.index], item.index, true),
      );
      const replacement = canNavigate(elementsRef.current[highlightedIndex], highlightedIndex, true)
        ? highlightedIndex
        : elementsRef.current.findIndex((element, index) => canNavigate(element, index, true));
      const fallback =
        replacement === -1
          ? elementsRef.current.findIndex((element, index) => canNavigate(element, index))
          : replacement;
      const next = active?.index ?? Math.max(fallback, 0);
      if (active || highlightedElement.current) {
        onHighlightedIndexChange(next);
      } else if (next !== highlightedIndex) {
        // Track a host only after explicit focus/navigation or an active item.
        // Before then the default entry index can follow a reordered list.
        (setExternalIndex ?? setInternalIndex)(next);
      }
    },
  );`,
        );
        body.replace(
          "useIsoLayoutEffect ( ( )",
          `React.useLayoutEffect(() => {
    const request = focusRequest.current;
    if (request && request.target === elementsRef.current[highlightedIndex]) {
      focusRequest.current = null;
      request.run();
    }
  }, [highlightedIndex]);

const relayKeyboardEvent = useStableCallback((event: React.KeyboardEvent) => {
    if (isNativeEventPrevented(event)) {
      return;
    }
    const keyEvent = event.nativeEvent ?? event;
    if (
      Object.entries(modifiers).some(
        ([modifier, prop]) =>
          keyEvent[prop] && !modifierKeys.includes(modifier as keyof typeof modifiers),
      )
    ) {
      return;
    }
    const key = keyEvent.key ?? event.key;
    const homeOrEnd = key === "Home" || key === "End";
    if (!COMPOSITE_KEYS.has(key) || (homeOrEnd && !enableHomeAndEndKeys)) {
      return;
    }
    const elements = elementsRef.current;
    const nativeTarget = (keyEvent as { target?: unknown }).target;
    const source = nativeTarget && typeof nativeTarget === "object" ? nativeTarget : event.target;
    let fromTarget = elements.indexOf(source as HTMLElement);
    if (typeof nativeTarget === "number" && nativeTarget > 0) {
      const tagOf = (element: HTMLElement | null) =>
        element && findNodeHandle(element as unknown as React.Component);
      if (fromTarget < 0 || tagOf(elements[fromTarget]) !== nativeTarget) {
        // A key can be delivered on a wrapper while its payload identifies the editor.
        const origin = elements.findIndex((element) => tagOf(element) === nativeTarget);
        if (origin >= 0) {
          fromTarget = origin;
        } else {
          const editor = TextInput.State.currentlyFocusedInput();
          if (editor && findNodeHandle(editor) === nativeTarget) return;
        }
      }
    }
    if (fromTarget < 0 && source && typeof source === "object" && "setSelection" in source) {
      return;
    }
    const from = fromTarget >= 0 ? fromTarget : highlightedIndex;
    const eligible = elements.flatMap((element, index) =>
      canNavigate(element, index) ? [index] : [],
    );
    const fromItem = elements[from];
    if (
      !eligible.length ||
      (fromItem &&
        items.current.get(fromItem)?.canNavigateFromInput?.(key, direction === "rtl") === false)
    ) {
      return;
    }

    const forwardKey = direction === "rtl" ? "ArrowLeft" : "ArrowRight";
    const backwardKey = direction === "rtl" ? "ArrowRight" : "ArrowLeft";
    const forward =
      (orientation !== "vertical" && key === forwardKey) ||
      (orientation !== "horizontal" && key === "ArrowDown");
    const backward =
      (orientation !== "vertical" && key === backwardKey) ||
      (orientation !== "horizontal" && key === "ArrowUp");
    const first = eligible[0];
    const last = eligible[eligible.length - 1];
    let next: number | undefined = from;
    let gridLooped = false;
    if (grid) {
      // Native hosts expose disabled and hidden state through item metadata.
      const gridDisabledIndices = Array.from(
        { length: elements.length },
        (_, index) => index,
      ).filter((index) => !canNavigate(elements[index], index));
      const gridEvent: React.KeyboardEvent =
        event.key === key ? event : Object.create(event, { key: { value: key } });
      next = grid({
        disabledIndices: gridDisabledIndices,
        elementsRef,
        event: gridEvent,
        highlightedIndex: from,
        loopFocus,
        maxIndex: last,
        minIndex: first,
        onLoop: onLoop
          ? (_, prevIndex, nextIndex) => {
              gridLooped = true;
              return onLoop(event, prevIndex, nextIndex, elementsRef);
            }
          : undefined,
        orientation,
        rtl: direction === "rtl",
      });
    }
    if (homeOrEnd) {
      next = key === "Home" ? first : last;
    } else if (next === from && !gridLooped && (forward || backward)) {
      next = forward
        ? eligible.find((index) => index > from)
        : eligible.findLast((index) => index < from);
      if (next === undefined && loopFocus) {
        next = forward ? first : last;
        next = onLoop?.(event, from, next, elementsRef) ?? next;
      }
    }
    if (
      next === undefined ||
      next === from ||
      !elements[next] ||
      (grid && !canNavigate(elements[next], next))
    ) {
      return;
    }
    if (stopEventPropagation) {
      event.stopPropagation();
    }
    event.preventDefault();
    const target = elements[next];
    items.current.get(target)?.onNavigationFocus?.(event);
    items.current.get(target)?.onNavigate?.(event);
    const scope = rootRef?.current;
    const tabCommand =
      (keyEvent as { rnbaseCompositeKey?: boolean }).rnbaseCompositeKey &&
      typeof nativeTarget === "number" && fromTarget >= 0 && scope
        ? findNodeHandle(target as unknown as React.Component)
        : null;
    const toolbarSource =
      (keyEvent as { rnbaseToolbarFocusFallback?: boolean }).rnbaseToolbarFocusFallback &&
      fromTarget >= 0
        ? elements[fromTarget]
        : null;
    const focus = () => {
      if (tabCommand != null && scope && typeof nativeTarget === "number") {
        focusNativeCompositeTab(scope, nativeTarget, tabCommand);
      } else if (!toolbarSource || !focusNativeToolbarNavigation(toolbarSource, target)) {
        target.focus?.();
      }
    };
    if (next === highlightedIndex) {
      focus();
    } else {
      focusRequest.current = { target, run: focus };
      onHighlightedIndexChange(next);
    }
  });`,
        );
        body.remove("const wrappedOnLoop", "const onKeyDown");
        body.replace(
          "const props",
          "const props: HTMLProps = { ref, onKeyDown: relayKeyboardEvent };",
        );
        body.replace(
          "return",
          `return {
    props,
    highlightedIndex,
    onHighlightedIndexChange,
    elementsRef,
    onMapChange,
    relayKeyboardEvent,
  };`,
        );
      }
      module.remove("function getFallbackIndex", "function isModifierKeySet");
    });
  },
});

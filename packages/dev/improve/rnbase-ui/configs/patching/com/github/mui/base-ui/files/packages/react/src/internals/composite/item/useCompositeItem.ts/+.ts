import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove("import from @base-ui/utils/isElementDisabled");
      module.before(
        'import { useCompositeListItem } from "../list/useCompositeListItem" ;',
        'import type { NativeCompositeItemMetadata } from "../root/useCompositeRoot.native";',
      );
      module.replace(
        'import type { UseCompositeListItemParameters } from "../list/useCompositeListItem" ;',
        'import type { UseCompositeItemParameters } from "./useCompositeItem.ts";',
      );
      module.replace(
        "export interface UseCompositeItemParameters",
        'export type { UseCompositeItemParameters } from "./useCompositeItem.ts";',
      );
      module.signature(
        "export function useCompositeItem",
        `export function useCompositeItem<M>(
  params: UseCompositeItemParameters<M> & { enabled?: boolean } = {},
): {
  compositeProps: HTMLProps;
  compositeRef: React.RefCallback<HTMLElement | null>;
  index: number;
} `,
      );
      {
        const body = module.body("export function useCompositeItem");
        body.replace(
          "const { highlightItemOnHover",
          "const context = useCompositeRootContext(true);",
        );
        body.before(
          "const isHighlighted",
          `const itemRef = React.useRef<HTMLElement | null>(null);

const enabled = params.enabled ?? true;

const compositeRef = useMergedRefs(enabled ? ref : undefined, itemRef);

const pendingFocus = React.useRef(false);

React.useLayoutEffect(() => {
    if (enabled && index >= 0 && pendingFocus.current) {
      pendingFocus.current = false;
      context?.onHighlightedIndexChange(index);
    }
  }, [context, enabled, index]);`,
        );
        body.replace(
          "const isHighlighted",
          "const isHighlighted = index >= 0 && context?.highlightedIndex === index;",
        );
        body.replace(
          "const itemRef",
          "const metadata = params.metadata as NativeCompositeItemMetadata | undefined;",
        );
        body.remove("const mergedRef");
        body.replace(
          "const compositeProps",
          `const compositeProps = {
    // Android D-pad traversal depends on the native focus graph even when the
    // app does not deliver hardware key events to JavaScript.
    focusable:
      !metadata?.hidden &&
      (!metadata?.disabled || metadata.focusableWhenDisabled === true ||
        (metadata.active === true && metadata.focusableWhenActive === true)),
    "data-composite-highlighted": isHighlighted ? "" : undefined,
    onFocus(event: React.FocusEvent) {
      if (event.target === event.currentTarget || event.target == null) {
        if (index >= 0) {
          context?.onHighlightedIndexChange(index);
        } else {
          pendingFocus.current = true;
        }
      }
    },
    onBlur() {
      pendingFocus.current = false;
    },
    onPointerMove(event: React.PointerEvent) {
      if (
        event.nativeEvent.pointerType === "mouse" &&
        context?.highlightItemOnHover &&
        !isHighlighted &&
        !metadata?.disabled
      ) {
        itemRef.current?.focus?.();
      }
    },
  };`,
        );
        body.replace(
          "return",
          "return { compositeProps: enabled ? compositeProps : {}, compositeRef, index };",
        );
      }
    });
  },
});

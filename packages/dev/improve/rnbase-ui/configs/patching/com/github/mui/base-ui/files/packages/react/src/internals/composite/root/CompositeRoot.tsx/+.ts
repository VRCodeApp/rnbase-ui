import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.before(
        "import from @base-ui/utils/empty",
        `import { findNodeHandle } from "react-native";
import { hasNativeCompositeEndpointKeys, hasNativeCompositeTabs, hasNativeCompositeTabOnly, nativeHardwareScopeProps } from "../../../rn-host";`,
      );
      // The native option is private to the composites opting into Android endpoint keys.
      module.before(
        "export interface CompositeRootProps",
        `interface NativeCompositeEndpointProps {
  nativeEndpointKeys?: boolean;
  nativeRovingTabs?: boolean;
  nativeCaptureAllArrows?: boolean;
}`,
      );
      module.signature(
        "export function CompositeRoot",
        `export function CompositeRoot<Metadata extends {}, State extends Record<string, any>>(
  componentProps: CompositeRoot.Props<Metadata, State> & NativeCompositeEndpointProps,
) `,
      );
      const body = module.body("export function CompositeRoot");
      body.before(
        "const direction",
        `const nativeEndpoints = enableHomeAndEndKeys && nativeEndpointKeys && hasNativeCompositeEndpointKeys;
const nativeTabs = nativeEndpoints && nativeRovingTabs && hasNativeCompositeTabs;
const nativeTabOnly = nativeRovingTabs && !nativeEndpointKeys && hasNativeCompositeTabOnly;
const registersItems = nativeEndpoints || nativeTabOnly;
const nativeRootRef = React.useRef<HTMLElement | null>(null);
const rootRef = providedRootRef ?? (nativeTabs || nativeTabOnly ? nativeRootRef : undefined);
const [hasEditor, setHasEditor] = React.useState(false);
const editorArrows = nativeTabOnly && orientation === "horizontal" && hasEditor &&
  nativeHardwareScopeProps?.compositeEditorDirection != null;
const [endpointTags, setEndpointTags] = React.useState<number[]>([]);

function registerEndpoints(map: Map<Node, CompositeMetadata<Metadata>>) {
  if (!registersItems) return;
  const nodes = Array.from(map.keys());
  if (nativeTabOnly) setHasEditor(nodes.some((node) => "setSelection" in node));
  const tags = nodes.map((node) =>
    findNodeHandle(node as unknown as React.Component),
  ).filter((tag) => tag != null);
  setEndpointTags((previous) =>
    previous.length === tags.length && previous.every((tag, index) => tag === tags[index])
      ? previous
      : tags,
  );
}`,
      );
      body.replace(
        "const { render",
        `const {
    render,
    className,
    style,
    refs = EMPTY_ARRAY,
    props = EMPTY_ARRAY as any[],
    state = EMPTY_OBJECT as State,
    stateAttributesMapping,
    highlightedIndex: highlightedIndexProp,
    onHighlightedIndexChange: onHighlightedIndexChangeProp,
    orientation,
    grid,
    loopFocus,
    onLoop,
    enableHomeAndEndKeys,
    onMapChange: onMapChangeProp,
    stopEventPropagation = true,
    rootRef: providedRootRef,
    disabledIndices,
    modifierKeys,
    highlightItemOnHover = false,
    tag = 'div',
    nativeEndpointKeys,
    nativeRovingTabs,
    nativeCaptureAllArrows,
    ...elementProps
  } = componentProps;`,
      );
      body.replace(
        "const element",
        `const highlightedTab = nativeTabs || nativeTabOnly ? elementsRef.current[highlightedIndex] : null;
const nativeProps = registersItems ? {
  compositeEndpointTags: endpointTags,
  ...(editorArrows && { compositeEditorDirection: direction }),
  ...(nativeTabOnly && disabledIndices?.length && nativeHardwareScopeProps?.compositeArrowExclusions != null && {
    compositeArrowExclusions: disabledIndices.flatMap((index) => {
      const element = elementsRef.current[index];
      const tag = element && findNodeHandle(element as unknown as React.Component);
      return tag == null ? [] : [tag];
    }),
  }),
  ...((nativeTabs || nativeTabOnly) && {
    compositeTabOrientation: nativeTabs ? orientation : undefined,
    compositeCaptureAllArrows:
      nativeTabs && nativeCaptureAllArrows && nativeHardwareScopeProps?.compositeCaptureAllArrows != null
        ? true : undefined,
    compositeTabOnly: nativeTabOnly || undefined,
    compositeTabStop: highlightedTab
      ? findNodeHandle(highlightedTab as unknown as React.Component) ?? 0
      : 0,
  }),
} : {};
const keyProps = editorArrows ? {
  ...defaultProps,
  onKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    const key = event.nativeEvent.key;
    const native = event.nativeEvent as KeyboardEvent & { rnbaseCompositeKey?: boolean };
    // Android has already decided whether this editor key belongs to the caret.
    if ((key === "ArrowLeft" || key === "ArrowRight") && !native.rnbaseCompositeKey &&
        typeof native.target === "number" && elementsRef.current.some((item) =>
          item && "setSelection" in item &&
          findNodeHandle(item as unknown as React.Component) === native.target)) return;
    defaultProps.onKeyDown?.(event);
  },
} : defaultProps;
const element = useRenderElement(tag, componentProps, {
    state,
    ref: refs,
    props: [keyProps, ...props, elementProps, nativeProps],
    stateAttributesMapping,
  });`,
      );
      body.replace(
        "return",
        `return (
    <CompositeRootContext.Provider value={contextValue}>
      <CompositeList<Metadata>
        elementsRef={elementsRef}
        onMapChange={(newMap) => {
          onMapChangeProp?.(newMap);
          onMapChangeUnwrapped(newMap);
          registerEndpoints(newMap);
        }}
      >
        {element}
      </CompositeList>
    </CompositeRootContext.Provider>
  );`,
      );
    });
  },
});

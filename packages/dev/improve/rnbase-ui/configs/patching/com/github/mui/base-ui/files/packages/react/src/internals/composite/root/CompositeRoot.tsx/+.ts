import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.before(
        "import from @base-ui/utils/empty",
        `import { findNodeHandle } from "react-native";
import { hasNativeCompositeEndpointKeys } from "../../../rn-host";`,
      );
      // The native option is private to the composites opting into Android endpoint keys.
      module.before(
        "export interface CompositeRootProps",
        `interface NativeCompositeEndpointProps {
  nativeEndpointKeys?: boolean;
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
const [endpointTags, setEndpointTags] = React.useState<number[]>([]);

function registerEndpoints(map: Map<Node, CompositeMetadata<Metadata>>) {
  if (!nativeEndpoints) return;
  const tags = Array.from(map.keys(), (node) =>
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
    rootRef,
    disabledIndices,
    modifierKeys,
    highlightItemOnHover = false,
    tag = 'div',
    nativeEndpointKeys,
    ...elementProps
  } = componentProps;`,
      );
      body.replace(
        "const element",
        `const element = useRenderElement(tag, componentProps, {
    state,
    ref: refs,
    props: [defaultProps, ...props, elementProps, nativeEndpoints ? { compositeEndpointTags: endpointTags } : {}],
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

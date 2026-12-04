import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.before(
        "import from ./ToolbarRootContext",
        `import { findNodeHandle } from "react-native";
import { hasNativeToolbarFocus } from "../../rn-host";
import { useDirection } from "../../internals/direction-context/DirectionContext";`,
      );
      const body = module.body("export const ToolbarRoot");
      body.before(
        "const disabledIndices",
        `const [highlightedIndex, setHighlightedIndex] = React.useState(0);
const direction = useDirection();
const toolbarFocus = React.useMemo(() => {
  if (!hasNativeToolbarFocus) return undefined;
  const items = Array.from(itemMap, ([node, { index, disabled: itemDisabled, focusableWhenDisabled }]) => ({
    tag: findNodeHandle(node as unknown as React.Component),
    index,
    disabled: itemDisabled,
    reachable: !itemDisabled || focusableWhenDisabled,
  }));
  return {
    tags: items.flatMap(({ tag, reachable }) => tag != null && reachable ? [tag] : []),
    disabled: items.flatMap(({ tag, disabled: itemDisabled }) =>
      tag != null && itemDisabled ? [tag] : [],
    ),
    active: items.find(({ index, reachable }) => index === highlightedIndex && reachable)?.tag ?? 0,
    vertical: orientation === "vertical",
    rtl: direction === "rtl",
  };
}, [direction, highlightedIndex, itemMap, orientation]);`,
      );
      body.replace(
        "return",
        `return (
    <ToolbarRootContext.Provider value={toolbarRootContext}>
      <CompositeRoot
        render={render}
        className={className}
        style={style}
        state={state}
        refs={[forwardedRef]}
        props={[defaultProps, elementProps, { toolbarFocus }]}
        highlightedIndex={hasNativeToolbarFocus ? highlightedIndex : undefined}
        onHighlightedIndexChange={hasNativeToolbarFocus ? setHighlightedIndex : undefined}
        disabledIndices={disabledIndices}
        loopFocus={loopFocus}
        onMapChange={setItemMap}
        orientation={orientation}
        highlightedIndex={toolbarFocus ? highlightedIndex : undefined}
        onHighlightedIndexChange={toolbarFocus ? setHighlightedIndex : undefined}
      />
    </ToolbarRootContext.Provider>
  );`,
      );
    });
  },
});

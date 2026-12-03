import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    const source = editStatements(root, (module) => {
      module.replace("import from react-dom", 'import { View } from "react-native";');
      module.remove(
        "import from @base-ui/utils/platform",
        "import from @base-ui/utils/owner",
        "const CURSOR_STYLE",
      );
      module.signature(
        "export const NumberFieldScrubAreaCursor",
        `export const NumberFieldScrubAreaCursor = React.forwardRef(function NumberFieldScrubAreaCursor(
  componentProps: NumberFieldScrubAreaCursorProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) `,
      );
      {
        const body = module.body("export const NumberFieldScrubAreaCursor");
        body.replace("const { isScrubbing", "const cursor = useNumberFieldScrubAreaContext();");
        body.remove("const [ domElement", "const shouldRender");
        body.replace(
          "const element",
          `const element = useRenderElement("div", componentProps, {
  enabled: cursor !== null,
  ref: forwardedRef,
  state,
  props: [{ role: "presentation" }, elementProps],
  stateAttributesMapping,
});`,
        );
        body.replace(
          "return",
          `return element && cursor && (
  <View
    pointerEvents="none"
    accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants"
    style={{
      position: "absolute",
      left: cursor.x,
      top: cursor.y,
      transform: [{ translateX: "-50%" }, { translateY: "-50%" }],
    }}
  >
    {element}
  </View>
);`,
        );
      }
      module.replace(
        "export interface NumberFieldScrubAreaCursorProps",
        `export interface NumberFieldScrubAreaCursorProps extends BaseUIComponentProps<
  "div",
  NumberFieldScrubAreaCursorState
> {}`,
      );
    });
    return source.replace(
      /A custom element to display[\s\S]+?\n \* Documentation:/,
      "A decorative View that tracks the mouse while its scrub area is active.\n *\n * Documentation:",
    );
  },
});

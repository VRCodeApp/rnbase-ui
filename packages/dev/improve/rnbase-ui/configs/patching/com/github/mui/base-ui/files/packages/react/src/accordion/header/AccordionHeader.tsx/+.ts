import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.after("import from react", 'import { Platform, Text } from "react-native";');
      module.before(
        "export const AccordionHeader",
        `function hasLayoutChild(children: React.ReactNode): boolean {
  return React.Children.toArray(children).some((child) => {
    if (!React.isValidElement<{ children?: React.ReactNode }>(child)) return false;
    if (child.type === React.Fragment) return hasLayoutChild(child.props.children);
    return child.type !== Text;
  });
}`,
      );
      module.body("export const AccordionHeader").replace(
        "const element",
        `// A Fabric paragraph lays out the trigger as an inline attachment and hides it from keyboard focus.
  const group = render == null && hasLayoutChild(elementProps.children);
  const element = useRenderElement(group ? "div" : "h3", componentProps, {
    state,
    ref: forwardedRef,
    // On Android, "accessible" also makes a View a keyboard focus stop.
    props: group
      ? { role: "heading", accessible: Platform.OS !== "android", importantForAccessibility: "yes", ...elementProps }
      : elementProps,
    stateAttributesMapping: accordionStateAttributesMapping,
  });`,
      );
    });
  },
});

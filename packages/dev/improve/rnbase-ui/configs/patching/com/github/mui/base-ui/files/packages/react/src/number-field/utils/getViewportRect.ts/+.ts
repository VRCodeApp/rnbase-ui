import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.before(
        "import from @base-ui/utils/owner",
        'import { Dimensions } from "react-native";',
      );
      module.body("export function getViewportRect").replace(
        "return",
        `const root = scrubAreaEl.ownerDocument?.documentElement ?? win.document?.documentElement;
  if (root) {
    return { left: 0, top: 0, right: root.clientWidth, bottom: root.clientHeight };
  }
  const { width, height } = Dimensions.get("window");
  return { left: 0, top: 0, right: width, bottom: height };`,
      );
    });
  },
});

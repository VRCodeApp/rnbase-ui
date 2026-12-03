import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.before(
        "import from ../../internals/useAnchorPositioning",
        `import type { ViewStyle } from "react-native";
import type { PopupInteractionStore } from "../../utils/popups/types";`,
      );
      module.replace(
        "import from ../../internals/useAnchorPositioning",
        'import type { Align, Side } from "../../internals/useAnchorPositioning";',
      );
      module.replace(
        "export type NavigationMenuPositionerContext",
        `export interface NavigationMenuPositionerContext {
  store: PopupInteractionStore;
  measureSize: () => (() => void) | undefined;
  side: Side;
  align: Align;
  anchorHidden: boolean;
  arrowRef: React.RefCallback<Element>;
  arrowUncentered: boolean;
  arrowStyles?: ViewStyle | undefined;
}`,
      );
    });
  },
});

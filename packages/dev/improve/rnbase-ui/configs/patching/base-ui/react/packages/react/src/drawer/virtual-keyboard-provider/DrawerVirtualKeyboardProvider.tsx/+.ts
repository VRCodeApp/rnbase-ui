import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove(
        "import from @floating-ui/utils/dom",
        "import from @base-ui/utils/addEventListener",
        "import from @base-ui/utils/owner",
        "import from @base-ui/utils/useAnimationFrame",
        "import from @base-ui/utils/useStableCallback",
        "import from @base-ui/utils/clamp",
        "import from @base-ui/utils/platform",
        "import from @base-ui/utils/useTimeout",
        "import from @base-ui/utils/shadowDom",
      );
      module.replace(
        "import from ../../utils/popups/element",
        `import { getDrawerKeyboardScope } from "./nativeDrawerKeyboardScope.native";

import type {
  DrawerVirtualKeyboardProviderProps,
  DrawerVirtualKeyboardProviderState,
} from "./DrawerVirtualKeyboardProvider.tsx";

export type {
  DrawerVirtualKeyboardProviderProps,
  DrawerVirtualKeyboardProviderState,
} from "./DrawerVirtualKeyboardProvider.tsx";`,
      );
      module.remove(
        "import from ../../utils/scrollable",
        "import from ../../utils/getElementAtPoint",
        "import from ../viewport/DrawerViewportCssVars",
        'import { DrawerVirtualKeyboardContext } from "./DrawerVirtualKeyboardContext" ;',
        'import type { DrawerVirtualKeyboardContext as DrawerVirtualKeyboardContextValue } from "./DrawerVirtualKeyboardContext" ;',
        "const KEYBOARD_RESIZE_THRESHOLD",
        "const KEYBOARD_VISIBILITY_MARGIN",
        "const KEYBOARD_REALIGN_INTERVAL",
        "const KEYBOARD_REALIGN_MAX_PASSES",
        "const KEYBOARD_SETTLE_FRAME_LIMIT",
        "const KEYBOARD_SCROLL_STALL_FRAMES",
        "const KEYBOARD_SCROLL_MAX_REISSUES",
        "const INPUT_TAP_MOVE_THRESHOLD",
        "const INPUT_TAP_HIT_SLOP",
        "const KEYBOARD_INPUT_TYPES",
        "interface ScrollAdjustment",
        "interface KeyboardVisualViewport",
        "interface KeyboardTouchTarget",
        "const KEYBOARD_TAP_BLOCKED",
      );
      module.signature(
        "export function DrawerVirtualKeyboardProvider",
        "export function DrawerVirtualKeyboardProvider({ children }: DrawerVirtualKeyboardProviderProps) ",
      );
      {
        const body = module.body("export function DrawerVirtualKeyboardProvider");
        body.replace(
          "const { children",
          `const dialog = useDialogRootContext();

React.useLayoutEffect(() => getDrawerKeyboardScope(dialog).attach(), [dialog]);`,
        );
        body.remove(
          "const store",
          "const open",
          "const mounted",
          "const modal",
          "const nestedOpenDialogCount",
          "const viewportElement",
          "const rootElement",
          "const nestedDrawerOpen",
          "const pendingKeyboardFocusMovedRef",
          "const keyboardTouchStartRef",
          "const focusedKeyboardTargetRef",
          "const keyboardScrollAdjustmentRef",
          "const programmaticKeyboardFocusRef",
          "const getKeyboardViewportRef",
          "const keyboardFocusFrame",
          "const keyboardRealignTimeout",
          "const restoreKeyboardScrollAdjustment",
          "const setKeyboardScrollSlack",
          "const animateKeyboardScroll",
          "const resetTouchTrackingState",
          "React . useEffect ( ( ) => {",
          "const onTouchStart",
          "const onTouchMove",
          "const onTouchEnd",
          "const contextValue",
        );
        body.replace("return", "return children;");
      }
      module.remove(
        "export interface DrawerVirtualKeyboardProviderState",
        "export interface DrawerVirtualKeyboardProviderProps",
      );
      module.replace(
        "export namespace DrawerVirtualKeyboardProvider",
        `export namespace DrawerVirtualKeyboardProvider {
  export type Props = DrawerVirtualKeyboardProviderProps;
  export type State = DrawerVirtualKeyboardProviderState;
}`,
      );
      module.remove(
        "function isKeyboardInputElement",
        "function resolveKeyboardInputTarget",
        "function resolveKeyboardTouchTarget",
        "function getContentEditableHost",
        "function resolveKeyboardTouchTargetFromPoint",
        "function dispatchKeyboardClick",
        "function focusKeyboardInputWithoutPageScroll",
        "function overrideGeometryDuringFocus",
        "function findKeyboardScrollTarget",
      );
    });
  },
});

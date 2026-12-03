import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove("import from ../../internals/types");
      module.before(
        "import from ./drawerContentAttribute",
        `import type { NativeHostRef, NativeHostRenderProps } from "../../rn-host.native";

import { useDrawerRootContext } from "../root/DrawerRootContext";
import { markDrawerSwipeIgnore } from "../viewport/useNativeDrawerPan.native";`,
      );
      module.before(
        "export const DrawerContent",
        `import type {
  DrawerContentProps as SharedDrawerContentProps,
  DrawerContentState,
} from "./DrawerContent.tsx";

import { adaptDrawerKeyboardScrollViews } from "./NativeDrawerKeyboardScrollView.native";

export type { DrawerContentState } from "./DrawerContent.tsx";

type DrawerContentRenderProps = Omit<NativeHostRenderProps<"div">, "ref"> & {
  // The render callback receives a merged ref callback. A ScrollView can pass its host subtype.
  ref?: React.RefCallback<NativeHostRef<"div">> | null | undefined;
};

export interface DrawerContentProps extends Omit<SharedDrawerContentProps, "render"> {
  /**
   * Leave gestures on this axis to the content and its descendants. An empty
   * attribute or true leaves gestures on both axes to the content.
   */
  "data-base-ui-swipe-ignore"?: string | boolean | undefined;
  render?:
    | React.ReactElement
    | ((props: DrawerContentRenderProps, state: DrawerContentState) => React.ReactElement)
    | undefined;
}`,
      );
      module.signature(
        "export const DrawerContent",
        `export const DrawerContent = React.forwardRef(function DrawerContent(
  componentProps: DrawerContentProps,
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) `,
      );
      {
        const body = module.body("export const DrawerContent");
        body.replace(
          "const { render",
          'const { render, className, style, "data-base-ui-swipe-ignore": swipeIgnore, ...elementProps } = componentProps;',
        );
        body.before(
          "return",
          `useDrawerRootContext();
  const pendingPen = React.useRef<{ target: EventTarget; id: number } | null>(null);
  function endPointer(event: React.PointerEvent) {
    if (pendingPen.current?.id === event.nativeEvent.pointerId) pendingPen.current = null;
  }

const element = useRenderElement("div", componentProps, {
    ref: forwardedRef,
    props: [
      { [DRAWER_CONTENT_ATTRIBUTE]: "" },
      elementProps,
      {
        onPointerDown(event) {
          pendingPen.current = event.nativeEvent.pointerType === "pen"
            ? { target: event.target, id: event.nativeEvent.pointerId }
            : null;
        },
        onPointerUp: endPointer,
        onPointerCancel: endPointer,
        onTouchStart(event) {
          // Some pen presses also deliver a touch start to the same content child.
          if (pendingPen.current && pendingPen.current.target === event.target) {
            pendingPen.current = null;
            markDrawerSwipeIgnore(event, true);
          } else if (swipeIgnore != null && swipeIgnore !== false) {
            markDrawerSwipeIgnore(event, swipeIgnore);
          }
        },
      },
    ],
  });`,
        );
        body.replace("return", "return adaptDrawerKeyboardScrollViews(element);");
      }
      module.remove("export interface DrawerContentProps", "export interface DrawerContentState");
    });
  },
});

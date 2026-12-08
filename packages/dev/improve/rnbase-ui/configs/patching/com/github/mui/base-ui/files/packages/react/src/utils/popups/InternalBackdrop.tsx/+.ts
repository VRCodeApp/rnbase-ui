import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.before("import from react", '"use client";');
      module.before(
        "export const InternalBackdrop",
        `import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
  type GestureResponderEvent,
} from "react-native";

import { useStableCallback } from "@base-ui/utils/useStableCallback";

import { useRenderElement } from "../../internals/useRenderElement";

import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";

import { measureNativeRect, type NativeRect } from "../../internals/useNativeAnchoredLayout.native";

import {
  dismissNativeOutside,
  getNativeDismissalStore,
  NativeOverlayContext,
} from "./portal/NativeOverlayLayer.native";

import { markNativeBackdropEvent } from "./portal/NativePortalHost.native";

import type { InternalBackdropProps } from "./InternalBackdrop.tsx";

export type { InternalBackdropProps, InternalBackdropState } from "./InternalBackdrop.tsx";

export const NativeBackdropStyle = StyleSheet.absoluteFill;

export function useNativeBackdropProps(
  store?: React.ContextType<typeof NativeOverlayContext>["store"],
) {
  const layer = React.useContext(NativeOverlayContext);
  const touch = React.useRef<{ store: typeof store } | null>(null);
  const onClick = useStableCallback((event: React.MouseEvent | GestureResponderEvent) => {
    const target = touch.current ? touch.current.store : getNativeDismissalStore();
    touch.current = null;
    const mouseButton = (event.nativeEvent as Partial<MouseEvent>).button;
    if (target && !(typeof mouseButton === 'number' && mouseButton > 0) && !isNativeEventPrevented(event)) {
      dismissNativeOutside(target, event.nativeEvent as MouseEvent | TouchEvent, {
        owner: store ?? layer.store,
      });
    }
  });
  return {
    focusable: false,
    onClick,
    onPointerUpCapture: markNativeBackdropEvent,
    onTouchStart(event: React.TouchEvent) {
      markNativeBackdropEvent(event);
      touch.current = { store: getNativeDismissalStore() };
    },
    onTouchEnd() {
      const gesture = touch.current;
      queueMicrotask(() => {
        if (touch.current === gesture) {
          touch.current = null;
        }
      });
    },
    onTouchCancel() {
      touch.current = null;
    },
  };
}`,
      );
      module.signature(
        "export const InternalBackdrop",
        `export const InternalBackdrop = React.forwardRef(function InternalBackdrop(
  { cutout, ...props }: InternalBackdropProps,
  ref: React.ForwardedRef<HTMLDivElement>,
) `,
      );
      {
        const body = module.body("export const InternalBackdrop");
        body.replace(
          "const { cutout",
          `const { width, height } = useWindowDimensions();

const [hole, setHole] = React.useState<NativeRect | null>(null);

const { onClick, ...interactionProps } = useNativeBackdropProps();

React.useLayoutEffect(() => {
    if (!cutout) {
      setHole(null);
      return undefined;
    }
    let live = true;
    function update() {
      measureNativeRect(cutout, (rect) => {
        if (live) {
          setHole((current) =>
            current &&
            rect &&
            current.x === rect.x &&
            current.y === rect.y &&
            current.width === rect.width &&
            current.height === rect.height
              ? current
              : rect,
          );
        }
      });
    }
    update();
    const timer = setInterval(update, 64);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [cutout, height, width]);`,
        );
        body.remove("let clipPath", "if ( cutout )");
        body.replace(
          "return",
          `return useRenderElement(
    "div",
    {},
    {
      ref,
      props: [
        {
          ...props,
          role: "presentation",
          accessible: false,
          "aria-hidden": true,
          pointerEvents: props.inert ? "none" : hole ? "box-none" : "auto",
          style: NativeBackdropStyle,
          ...interactionProps,
          onClick: hole ? undefined : onClick,
          children:
            hole &&
            [
              { top: 0, left: 0, right: 0, height: hole.y },
              { top: hole.y + hole.height, left: 0, right: 0, bottom: 0 },
              { top: hole.y, height: hole.height, left: 0, width: hole.x },
              { top: hole.y, height: hole.height, left: hole.x + hole.width, right: 0 },
            ].map((region, index) => (
              <Pressable
                key={index}
                accessible={false}
                focusable={false}
                onPress={onClick}
                style={{ position: "absolute", ...region }}
              />
            )),
        },
      ],
    },
  );`,
        );
      }
      module.remove(
        "export interface InternalBackdropState",
        "export interface InternalBackdropProps",
        "export namespace InternalBackdrop",
      );
    });
  },
});

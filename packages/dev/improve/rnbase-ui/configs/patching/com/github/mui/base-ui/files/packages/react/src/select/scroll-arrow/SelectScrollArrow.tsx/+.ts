import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove(
        "import from @base-ui/utils/useIsoLayoutEffect",
        "import from ../../internals/types",
        "import from ../root/SelectRootContext",
        "import from ../positioner/SelectPositionerContext",
        "import from ../../internals/useAnchorPositioning",
        'import type { TransitionStatus } from "../../internals/useTransitionStatus" ;',
        "import from ../../internals/useOpenChangeComplete",
      );
      module.replace(
        "import from ../../utils/scrollEdges",
        `import { useSelectPositionerContext } from "../positioner/SelectPositionerContext";

import { useSelectRootContext } from "../root/SelectRootContext";

import { useNativeAnimation, type NativeAnimation } from "../../internals/useNativeAnimation.native";

import type { ScrollView } from "react-native";

import { scrollNativeSelect } from "../utils/useNativeSelectScroll.native";

import type { SelectScrollArrowProps, SelectScrollArrowState } from "./SelectScrollArrow.tsx";

export type { SelectScrollArrowProps, SelectScrollArrowState } from "./SelectScrollArrow.tsx";`,
      );
      module.signature(
        "export const SelectScrollArrow",
        `export const SelectScrollArrow = React.forwardRef(function SelectScrollArrow(
  componentProps: SelectScrollArrowProps & { onExit?: NativeAnimation | undefined },
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
) `,
      );
      {
        const body = module.body("export const SelectScrollArrow");
        body.replace(
          "const { render",
          `const {
    render: _render,
    className: _className,
    style: _style,
    direction,
    keepMounted,
    onExit,
    ...elementProps
  } = componentProps;`,
        );
        body.remove("const isUp");
        body.replace("const { side", "const { side } = useSelectPositionerContext();");
        body.replace(
          "const visibleSelector",
          `const isUp = direction === "up";

const key = isUp ? "scrollUpArrowVisible" : "scrollDownArrowVisible";

const atScrollableEdge = store.useState(key);

const open = store.useState("open");

const method = store.useState("openMethod");`,
        );
        body.remove("const stateVisible", "const openMethod");
        body.replace(
          "const visible",
          'const visible = open && atScrollableEdge && method !== "touch";',
        );
        body.replace(
          "const scrollArrowRef",
          `const hoverRun = React.useRef<object | null>(null);
const lastMove = React.useRef<{ pointerId: number; x: number; y: number } | null>(null);
const [element, setElement] = React.useState<HTMLElement | null>(null);
const popup = store.useState("popupElement") as unknown as ScrollView | null;
const list = store.useState("listElement");
const popupInset = store.useState(isUp ? "popupScrollOffset" : "popupScrollRemaining");
const scroller = popup?.getNativeScrollRef?.();
// A direct popup child is positioned in the scrolling content's coordinates.
const inset = !list && scroller != null && element?.parentElement?.parentElement === scroller
  ? popupInset
  : 0;

const stop = React.useCallback(() => {
    hoverRun.current = null;
    timeout.clear();
  }, [timeout]);

function advance(isCurrent: () => boolean) {
    if (ending || !store.select("open")) return;
    if (store.state[key]) store.set("activeIndex", null);
    return scrollNativeSelect(store, direction, isCurrent);
  }

async function repeat(run: object) {
    const isCurrent = () => hoverRun.current === run;
    await advance(isCurrent);
    if (!isCurrent()) return;
    if (store.select("open") && store.state[key]) timeout.start(40, () => repeat(run));
    else stop();
  }

React.useLayoutEffect(() => stop, [stop, visible]);`,
        );
        body.replace(
          "const { mounted",
          `const canAnimate = open && method !== "touch" && onExit != null;
  const { mounted, setMounted } = useTransitionStatus(visible && canAnimate);
  const ending = canAnimate && !visible && mounted;
  useNativeAnimation(ending ? onExit : undefined, () => setMounted(false));
  React.useLayoutEffect(() => {
    if (!canAnimate && mounted) setMounted(false);
  }, [canAnimate, mounted, setMounted]);`,
        );
        body.remove("useIsoLayoutEffect ( ( )", "useOpenChangeComplete ( { open");
        body.replace(
          "const state",
          `const state: SelectScrollArrowState = {
    direction,
    visible,
    side,
    transitionStatus: ending ? "ending" : undefined,
  };`,
        );
        body.remove(
          "const defaultProps",
          "const element",
          "const shouldRender",
          "if ( ! shouldRender",
        );
        body.replace(
          "return",
          `return useRenderElement("div", componentProps, {
    enabled: visible || ending || keepMounted === true,
    ref: [forwardedRef, setElement],
    state,
    stateAttributesMapping: transitionStatusMapping,
    props: [
      {
        "aria-hidden": true,
        hidden: !visible && !ending,
        pointerEvents: ending ? "none" : undefined,
        focusable: false,
        style: { position: "absolute", [isUp ? "top" : "bottom"]: inset, zIndex: 1 },
        children: isUp ? "▲" : "▼",
        onClick() {
          void advance(() => true);
        },
        onPointerMove(event: React.PointerEvent) {
          const { pointerType, movementX, movementY, pointerId, screenX, screenY } = event.nativeEvent;
          if (ending || pointerType !== "mouse") return;
          const previous = lastMove.current;
          if (Number.isFinite(screenX) && Number.isFinite(screenY)) {
            lastMove.current = { pointerId, x: screenX, y: screenY };
          }
          const moved = movementX != null || movementY != null
            ? Boolean(movementX || movementY)
            : previous?.pointerId !== pointerId || previous?.x !== screenX || previous?.y !== screenY;
          if (!moved || hoverRun.current) return;
          const run = {};
          hoverRun.current = run;
          timeout.start(40, () => repeat(run));
        },
        onPointerLeave() {
          lastMove.current = null;
          stop();
        },
      },
      elementProps,
    ],
  });`,
        );
      }
      module.remove(
        "export interface SelectScrollArrowState",
        "export interface SelectScrollArrowProps",
      );
      module.replace(
        "export namespace SelectScrollArrow",
        `export namespace SelectScrollArrow {
  export type Props = SelectScrollArrowProps;
  export type State = SelectScrollArrowState;
}`,
      );
      module.remove("function getTargetScrollTop");
    });
  },
});

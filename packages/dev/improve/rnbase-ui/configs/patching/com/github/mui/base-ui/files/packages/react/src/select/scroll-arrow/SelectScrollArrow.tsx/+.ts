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
          `function advance() {
    if (ending || !store.select("open")) return;
    if (store.state[key]) store.set("activeIndex", null);
    scrollNativeSelect(store, direction);
  }

function repeat() {
    advance();
    if (store.select("open") && store.state[key]) timeout.start(40, repeat);
  }

React.useEffect(() => {
    if (!visible) timeout.clear();
  }, [timeout, visible]);`,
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
    ref: forwardedRef,
    state,
    stateAttributesMapping: transitionStatusMapping,
    props: [
      {
        "aria-hidden": true,
        hidden: !visible && !ending,
        pointerEvents: ending ? "none" : undefined,
        focusable: false,
        style: { position: "absolute", [isUp ? "top" : "bottom"]: 0, zIndex: 1 },
        children: isUp ? "▲" : "▼",
        onClick: advance,
        onPointerMove(event: React.PointerEvent) {
          if (ending) return;
          const { pointerType, movementX, movementY } = event.nativeEvent;
          if (pointerType === "mouse" && !(movementX === 0 && movementY === 0) && !timeout.isStarted()) {
            timeout.start(40, repeat);
          }
        },
        onPointerLeave() {
          timeout.clear();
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

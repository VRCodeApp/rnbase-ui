import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from ../../internals/types",
        `import { View, useWindowDimensions } from "react-native";

import { measureNativeRect, type NativeRect } from "../../internals/useNativeAnchoredLayout.native";`,
      );
      module.before(
        "import from ../root/NavigationMenuRootContext",
        `import {
  NativeBackdropStyle,
  useNativeBackdropProps,
} from "../../utils/popups/InternalBackdrop.native";

import { popupTransitionStateMapping } from "../../utils/popups/popupStateMapping";`,
      );
      module.replace(
        "import from ../../internals/useTransitionStatus",
        `import type {
  NavigationMenuBackdropProps,
  NavigationMenuBackdropState,
} from "./NavigationMenuBackdrop.tsx";

export type {
  NavigationMenuBackdropProps,
  NavigationMenuBackdropState,
} from "./NavigationMenuBackdrop.tsx";`,
      );
      module.remove("import from ../../utils/popups/popupStateMapping");
      {
        const body = module.body("export const NavigationMenuBackdrop");
        body.replace(
          "const { render",
          `const {
    render: _render,
    className: _className,
    style: _style,
    children,
    ...elementProps
  } = componentProps;`,
        );
        body.replace(
          "const { open",
          "const { open, mounted, transitionStatus, store, rootRef } = useNavigationMenuRootContext();",
        );
        body.before(
          "const state",
          `const backdrop = React.useRef<HTMLDivElement | null>(null);

const { width, height } = useWindowDimensions();

const [hole, setHole] = React.useState<NativeRect | null>(null);

const backdropProps = useNativeBackdropProps(store);

React.useLayoutEffect(() => {
    if (!open) {
      setHole(null);
      return undefined;
    }

    let active = true;
    function update() {
      measureNativeRect(backdrop.current, (bounds) => {
        measureNativeRect(rootRef.current, (root) => {
          if (!active || !bounds || !root) {
            return;
          }
          const x = Math.max(0, Math.min(bounds.width, root.x - bounds.x));
          const y = Math.max(0, Math.min(bounds.height, root.y - bounds.y));
          const right = Math.max(x, Math.min(bounds.width, root.x + root.width - bounds.x));
          const bottom = Math.max(y, Math.min(bounds.height, root.y + root.height - bounds.y));
          const next = { x, y, width: right - x, height: bottom - y };
          setHole((current) =>
            current &&
            current.x === next.x &&
            current.y === next.y &&
            current.width === next.width &&
            current.height === next.height
              ? current
              : next,
          );
        });
      });
    }

    update();
    const frame = requestAnimationFrame(update);
    // A scrolling ancestor can move the root without laying out either element.
    const timer = setInterval(update, 64);
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      clearInterval(timer);
    };
  }, [open, rootRef, width, height]);`,
        );
        body.remove("const element");
        body.replace(
          "return",
          `return useRenderElement("div", componentProps, {
    state,
    ref: [forwardedRef, backdrop],
    props: [
      {
        ...backdropProps,
        role: "presentation",
        hidden: !mounted,
        "aria-hidden": true,
        accessible: false,
        collapsable: false,
        pointerEvents: open ? "box-none" : "none",
        style: NativeBackdropStyle,
        children: (
          <React.Fragment>
            {children}
            {open &&
              hole &&
              [
                { top: 0, left: 0, right: 0, height: hole.y },
                { top: hole.y + hole.height, left: 0, right: 0, bottom: 0 },
                { top: hole.y, height: hole.height, left: 0, width: hole.x },
                { top: hole.y, height: hole.height, left: hole.x + hole.width, right: 0 },
              ].map((bounds, index) => (
                <View
                  key={index}
                  collapsable={false}
                  accessible={false}
                  style={{ position: "absolute", ...bounds }}
                />
              ))}
          </React.Fragment>
        ),
      },
      elementProps,
    ],
    stateAttributesMapping: popupTransitionStateMapping,
  });`,
        );
      }
      module.remove(
        "export interface NavigationMenuBackdropState",
        "export interface NavigationMenuBackdropProps",
      );
    });
  },
});

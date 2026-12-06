import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove(
        "import from ../../utils/popups/tree/PopupTree",
        "import from ../../internals/types",
        "import from ../root/NavigationMenuRootContext",
        "import from ../utils/isOutsideMenuEvent",
      );
      module.before(
        "export const NavigationMenuLink",
        `import { useCompositeRootContext } from "../../internals/composite/root/CompositeRootContext";

import { useNavigationMenuFocusRef } from "../../internals/NativeHardwareKeyScope.native";

import { useRenderElement } from "../../internals/useRenderElement";

import { useNavigationMenuRootContext } from "../root/NavigationMenuRootContext";

import type { NavigationMenuLinkProps, NavigationMenuLinkState } from "./NavigationMenuLink.tsx";

export type { NavigationMenuLinkProps, NavigationMenuLinkState } from "./NavigationMenuLink.tsx";`,
      );
      {
        const body = module.body("export const NavigationMenuLink");
        body.replace(
          "const { className",
          `const {
    className,
    render,
    style,
    active = false,
    closeOnClick = false,
    ...elementProps
  } = componentProps;`,
        );
        body.replace("const { setValue", "const { setValue } = useNavigationMenuRootContext();");
        body.replace(
          "const nodeId",
          `const inComposite = Boolean(useCompositeRootContext(true));

const popupFocusRef = useNavigationMenuFocusRef(!render);

const props = [
    {
      "aria-current": active ? "page" : undefined,
      "aria-selected": active || undefined,
      onClick(event: React.MouseEvent) {
        if (closeOnClick) {
          setValue(null, createChangeEventDetails(REASONS.linkPress, event.nativeEvent));
        }
      },
    },
    elementProps,
  ];

const element = useRenderElement("a", componentProps, {
    enabled: !inComposite,
    state: { active },
    ref: [popupFocusRef, forwardedRef],
    props,
  });`,
        );
        body.remove("const tree", "const state", "const defaultProps");
        body.replace(
          "return",
          `return inComposite ? (
    <CompositeItem
      tag="a"
      render={render}
      className={className}
      style={style}
      refs={[popupFocusRef, forwardedRef]}
      state={{ active }}
      props={props}
    />
  ) : (
    element
  );`,
        );
      }
      module.remove(
        "export interface NavigationMenuLinkState",
        "export interface NavigationMenuLinkProps",
      );
    });
  },
});

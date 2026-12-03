import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from ../../internals/types",
        `import { useStableCallback } from "@base-ui/utils/useStableCallback";

import { useBaseUiId } from "../../internals/useBaseUiId";

import type { NativeAnimation } from "../../internals/useNativeAnimation.native";

import { resolveRenderedId } from "../../internals/resolveRenderedId";`,
      );
      module.before(
        "import from ../root/NavigationMenuRootContext",
        `import { popupTransitionStateMapping } from "../../utils/popups/popupStateMapping";

import { useNavigationMenuPositionerContext } from "../positioner/NavigationMenuPositionerContext";`,
      );
      module.replace(
        "import from ../../internals/useTransitionStatus",
        `import type {
  NavigationMenuPopupProps as SharedNavigationMenuPopupProps,
  NavigationMenuPopupState,
} from "./NavigationMenuPopup.tsx";

export type { NavigationMenuPopupState } from "./NavigationMenuPopup.tsx";

export interface NavigationMenuPopupProps extends SharedNavigationMenuPopupProps {
  /** Starts the native exit. Call complete to release the popup and return a cleanup to stop it if interrupted. */
  onExit?: NativeAnimation | undefined;
}`,
      );
      module.remove(
        "import from ../../internals/useBaseUiId",
        "import from ../positioner/NavigationMenuPositionerContext",
        "import from ../../internals/direction-context/DirectionContext",
        "import from ../../utils/popups/popupStateMapping",
        "import from ../../internals/useAnchorPositioning",
        "import from ../../internals/getDisabledMountTransitionStyles",
      );
      {
        const body = module.body("export const NavigationMenuPopup");
        body.replace(
          "const { render",
          `const {
    render: _render,
    className: _className,
    style: _style,
    id: idProp,
    onExit,
    ...elementProps
  } = componentProps;`,
        );
        body.replace(
          "const { open",
          `const { open, transitionStatus, setPopupId, setPopupElement, setExitAnimation, popupFocusProps } =
    useNavigationMenuRootContext();`,
        );
        body.replace(
          "const positioning",
          "const positioning = useNavigationMenuPositionerContext(true);",
        );
        body.remove("const direction");
        body.replace(
          "const id",
          "const id = resolveRenderedId(componentProps, useBaseUiId(idProp)) || undefined;",
        );
        body.before(
          "const state",
          `const runExit = useStableCallback(onExit);
  const hasExit = onExit != null;
  React.useLayoutEffect(() => {
    if (!hasExit) return undefined;
    setExitAnimation(() => runExit);
    return () => setExitAnimation((current) => current === runExit ? undefined : current);
  }, [hasExit, runExit, setExitAnimation]);

  React.useLayoutEffect(() => {
    setPopupId(id);
    return () => setPopupId((previous) => (previous === id ? undefined : previous));
  }, [id, setPopupId]);`,
        );
        body.replace(
          "const state",
          `const state: NavigationMenuPopupState = {
    open,
    transitionStatus,
    side: positioning?.side ?? "bottom",
    align: positioning?.align ?? "center",
    anchorHidden: positioning?.anchorHidden ?? false,
  };`,
        );
        body.remove(
          "let isPhysicalLeft",
          "if ( direction ===",
          "const isOriginSide",
          "const element",
        );
        body.replace(
          "return",
          `return useRenderElement("nav", componentProps, {
    state,
    ref: [forwardedRef, setPopupElement],
    props: [{ id, ...popupFocusProps }, elementProps],
    stateAttributesMapping: popupTransitionStateMapping,
  });`,
        );
      }
      module.remove(
        "export interface NavigationMenuPopupState",
        "export interface NavigationMenuPopupProps",
      );
    });
  },
});

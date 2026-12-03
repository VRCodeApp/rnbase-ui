import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove("import from ../../utils/popups/floating-root/FloatingRootStore");
      module.before(
        "import from ./NavigationMenuRoot",
        `import type { NativeAnimation } from "../../internals/useNativeAnimation.native";
import type { PopupInteractionStore } from "../../utils/popups/types";`,
      );
      module.replace(
        "export type NavigationMenuPopupAutoSizeResetState",
        `export interface ContentEntry {
  id: string | undefined;
  value: unknown;
  render: (open: boolean) => React.ReactNode;
}`,
      );
      module.replace(
        "export interface NavigationMenuRootContext",
        `export interface NavigationMenuRootContext<Value = any> {
  open: boolean;
  value: NavigationMenuRoot.Value<Value>;
  displayedValue: NavigationMenuRoot.Value<Value>;
  setValue: (
    value: NavigationMenuRoot.Value<Value>,
    eventDetails: Omit<NavigationMenuRoot.ChangeEventDetails, "preventUnmountOnClose">,
  ) => void;
  transitionStatus: TransitionStatus;
  mounted: boolean;
  store: PopupInteractionStore;
  nested: boolean;
  orientation: "horizontal" | "vertical";
  activationDirection: "left" | "right" | "up" | "down" | null;
  delay: number;
  closeDelay: number;
  activeTrigger: HTMLElement | null;
  contents: ReadonlyMap<string, ContentEntry>;
  registerContent: (key: string, entry: ContentEntry) => () => void;
  registerTrigger: (value: unknown, node: HTMLElement | null) => void;
  popupId: string | undefined;
  setPopupId: React.Dispatch<React.SetStateAction<string | undefined>>;
  setPopupElement: React.RefCallback<HTMLElement>;
  setExitAnimation: React.Dispatch<React.SetStateAction<NativeAnimation | undefined>>;
  positionerElement: HTMLElement | null;
  setPositionerElement: React.RefCallback<HTMLElement>;
  viewport: HTMLElement | null;
  setViewport: React.RefCallback<HTMLElement>;
  rootRef: React.RefObject<HTMLElement | null>;
  requestHover: (
    value: NavigationMenuRoot.Value<Value>,
    event: React.SyntheticEvent,
    leavePortal?: boolean,
  ) => boolean;
  cancelHover: () => void;
  cancelHoverPath: () => void;
  shouldKeepHoverOpen: (value: NavigationMenuRoot.Value<Value>) => boolean;
  hoverProps: Pick<React.HTMLAttributes<HTMLElement>, "onPointerEnter" | "onPointerLeave">;
  popupFocusProps: Pick<React.HTMLAttributes<HTMLElement>, "onKeyDown" | "onFocus" | "onBlur">;
}`,
      );
      module.replace(
        "export const NavigationMenuRootContext",
        `export const NavigationMenuRootContext = React.createContext<NavigationMenuRootContext | undefined>(
  undefined,
);`,
      );
      module.after(
        "if ( process .",
        `export function useNavigationMenuRootContext<Value = any>(
  optional?: false,
): NavigationMenuRootContext<Value>;

export function useNavigationMenuRootContext<Value = any>(
  optional: true,
): NavigationMenuRootContext<Value> | undefined;

export function useNavigationMenuRootContext(optional = false) {
  const context = React.useContext(NavigationMenuRootContext);
  if (!context && !optional) {
    throw new Error(
      "Base UI: NavigationMenuRootContext is missing. Navigation Menu parts must be placed within <NavigationMenu.Root>.",
    );
  }
  return context;
}`,
      );
      module.remove(
        "function useNavigationMenuRootContext < Value = any > ( optional ? : false",
        "function useNavigationMenuRootContext < Value = any > ( optional :",
        "function useNavigationMenuRootContext < Value = any > ( optional ? : boolean",
        "export const NavigationMenuTreeContext",
        "function useNavigationMenuTreeContext",
        "export { useNavigationMenuRootContext ,",
      );
    });
  },
});

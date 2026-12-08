import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove(
        'import { useEnhancedClickHandler } from "@base-ui/utils/useEnhancedClickHandler" ;',
        "import from @base-ui/utils/platform",
      );
      module.after(
        "import from react",
        'import { useResponderMousePress } from "../../../internals/nativeMouseModifiers.native";\nimport { hasAndroidViewClickPayload } from "../../../internals/nativeKeyboardEvent.native";',
      );
      module.signature(
        "export function useOpenMethodTriggerProps",
        `export function useOpenMethodTriggerProps(
  open: boolean | (() => boolean),
  setOpenMethod: (interactionType: InteractionType | null) => void,
  trackPointerType = false,
  trackNonPointerPress = false,
  trackResponderMouse = false,
) `,
      );
      {
        const body = module.body("export function useOpenMethodTriggerProps");
        body.replace(
          "const handleTriggerClick",
          `const pointerType = React.useRef<string | undefined>(undefined);
const responderMouse = useResponderMousePress(trackResponderMouse);

const onPointerDown = useStableCallback((event: React.PointerEvent) => {
    pointerType.current = event.nativeEvent.pointerType;
  });

const onPointerCancel = useStableCallback(() => {
    pointerType.current = undefined;
  });

const onClick = useStableCallback((event: React.MouseEvent) => {
    const nativeEvent = event.nativeEvent as PointerEvent & {
      actionName?: string;
      identifier?: number;
      key?: string;
    };
    const responderPointer = trackResponderMouse ? responderMouse.takeMouse(event) : undefined;
    const pointer = trackPointerType
      ? nativeEvent.pointerType || pointerType.current || responderPointer
      : undefined;
    pointerType.current = undefined;
    if (!(typeof open === "function" ? open() : open)) {
      // Stock Android View activation emits a click with no pointer payload.
      // Android's Enter on a focused View arrives as that bare click.
      const nonPointer = (trackPointerType && hasAndroidViewClickPayload(nativeEvent)) ||
        (trackNonPointerPress &&
          (nativeEvent.actionName === "activate" || nativeEvent.key !== undefined ||
            (event.type === "click" && !pointer && nativeEvent.identifier === undefined)));
      setOpenMethod(nonPointer ? "keyboard" : pointer === "mouse" || pointer === "pen" ? pointer : "touch");
    }
  });`,
        );
        body.remove("const { onClick");
        body.replace(
          "return",
          `return React.useMemo(
    () => (trackPointerType ? { ...responderMouse.touchProps, onClick, onPointerDown, onPointerCancel } : { onClick }),
    [onClick, onPointerCancel, onPointerDown, responderMouse.touchProps, trackPointerType],
  );`,
        );
      }
      module.signature(
        "export function useOpenInteractionType",
        "export function useOpenInteractionType(open: boolean, trackPointerType = false) ",
      );
      {
        const body = module.body("export function useOpenInteractionType");
        body.replace(
          "const triggerProps",
          "const triggerProps = useOpenMethodTriggerProps(open, setOpenMethod, trackPointerType, false, trackPointerType);",
        );
        body.replace(
          "useValueChanged ( open ,",
          `useValueChanged(open, (previous) => {
    if (previous && !open) {
      setOpenMethod(null);
    }
  });`,
        );
      }
    });
  },
});

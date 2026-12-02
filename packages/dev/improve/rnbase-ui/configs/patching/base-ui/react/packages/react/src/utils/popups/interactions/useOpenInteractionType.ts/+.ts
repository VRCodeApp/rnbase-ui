import { definePatch, editStatements } from "@-/dev.improve.rnbase-ui.configs/patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.remove(
        'import { useEnhancedClickHandler } from "@base-ui/utils/useEnhancedClickHandler" ;',
        "import from @base-ui/utils/platform",
      );
      module.signature(
        "export function useOpenMethodTriggerProps",
        `export function useOpenMethodTriggerProps(
  open: boolean | (() => boolean),
  setOpenMethod: (interactionType: InteractionType | null) => void,
  trackPointerType = false,
) `,
      );
      {
        const body = module.body("export function useOpenMethodTriggerProps");
        body.replace(
          "const handleTriggerClick",
          `const pointerType = React.useRef<string | undefined>(undefined);

const onPointerDown = useStableCallback((event: React.PointerEvent) => {
    pointerType.current = event.nativeEvent.pointerType;
  });

const onPointerCancel = useStableCallback(() => {
    pointerType.current = undefined;
  });

const onClick = useStableCallback((event: React.MouseEvent) => {
    const pointer = trackPointerType
      ? (event.nativeEvent as PointerEvent).pointerType || pointerType.current
      : undefined;
    pointerType.current = undefined;
    if (!(typeof open === "function" ? open() : open)) {
      setOpenMethod(pointer === "mouse" || pointer === "pen" ? pointer : "touch");
    }
  });`,
        );
        body.remove("const { onClick");
        body.replace(
          "return",
          `return React.useMemo(
    () => (trackPointerType ? { onClick, onPointerDown, onPointerCancel } : { onClick }),
    [onClick, onPointerCancel, onPointerDown, trackPointerType],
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
          "const triggerProps = useOpenMethodTriggerProps(open, setOpenMethod, trackPointerType);",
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

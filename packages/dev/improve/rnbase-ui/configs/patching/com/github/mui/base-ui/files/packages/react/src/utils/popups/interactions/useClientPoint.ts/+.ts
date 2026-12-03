import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @base-ui/utils/addEventListener",
        'import type { PointerEvent } from "react-native";',
      );
      module.replace(
        "import from @base-ui/utils/shadowDom",
        'import { measureNativeRect } from "../../../internals/useNativeAnchoredLayout.native";',
      );
      module.remove("import from @floating-ui/utils/dom");
      module.replace(
        "import from ../types",
        'import type { PopupInteractionStore, ReferenceType } from "../types";',
      );
      module.replace(
        "import from ../event",
        `import type { UseClientPointProps } from "./useClientPoint.ts";

export type { UseClientPointProps } from "./useClientPoint.ts";`,
      );
      module.remove(
        "function createVirtualElement",
        "function isMouseBasedEvent",
        "export interface UseClientPointProps",
      );
      module.signature(
        "export function useClientPoint",
        `export function useClientPoint(
  store: PopupInteractionStore,
  { enabled = true, axis = "both" }: UseClientPointProps = {},
) `,
      );
      {
        const body = module.body("export function useClientPoint");
        body.replace(
          "const { enabled",
          "const point = React.useRef<{ x: number; y: number } | null>(null);",
        );
        body.remove(
          "const open",
          "const floating",
          "const domReference",
          "const storeContext",
          "const initialRef",
          "const cleanupListenerRef",
          "const [ pointerType",
          "const [ reactive",
          "const resetReference",
          "const setReference",
          "const handleReferenceEnterOrMove",
          "const openCheck",
          "React . useEffect ( ( ) => { if ( ! enabled )",
          "React . useEffect ( ( ) => (",
          "React . useEffect ( ( ) => { if ( enabled",
          "React . useEffect ( ( ) => { if ( ! enabled &&",
        );
        body.replace(
          "const reference",
          `const reference = React.useMemo(
    () => ({
      measureInWindow(receive: (x: number, y: number, width: number, height: number) => void) {
        measureNativeRect(store.select("anchorElement"), (anchor) => {
          const cursor = point.current;
          if (!cursor && !anchor) {
            return;
          }
          receive(
            axis === "y" ? (anchor?.x ?? 0) : (cursor?.x ?? anchor?.x ?? 0),
            axis === "x" ? (anchor?.y ?? 0) : (cursor?.y ?? anchor?.y ?? 0),
            axis === "y" ? (anchor?.width ?? 0) : 0,
            axis === "x" ? (anchor?.height ?? 0) : 0,
          );
        });
      },
    }),
    [axis, store],
  );`,
        );
        body.before(
          "return",
          `React.useLayoutEffect(() => {
    if (!enabled) return undefined;
    if (point.current) {
      store.set("anchorOverride", reference as unknown as ReferenceType);
    }
    return () => {
      if (store.select("anchor") === reference) {
        store.set("anchorOverride", null);
      }
    };
  }, [enabled, reference, store]);

const onPointerMove = useStableCallback((event: PointerEvent) => {
    const { pageX, pageY, pointerType } = event.nativeEvent;
    if (pointerType !== "touch") {
      point.current = { x: pageX, y: pageY };
      if (store.select("anchor") !== reference) {
        store.set("anchorOverride", reference as unknown as ReferenceType);
      }
    }
  });`,
        );
        body.replace(
          "return",
          `return React.useMemo(() => {
    const props = { onPointerMove };
    return enabled ? { reference: props, trigger: props } : {};
  }, [enabled, onPointerMove]);`,
        );
      }
    });
  },
});

import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @base-ui/utils/addEventListener",
        'import { Platform, type PointerEvent } from "react-native";',
      );
      module.replace(
        "import from @base-ui/utils/shadowDom",
        `import { measureNativeRect } from "../../../internals/useNativeAnchoredLayout.native";
import { NativePortalDestinationContext, nativePortalContains } from "../portal/NativePortalHost.native";`,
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
          `const destination = React.useContext(NativePortalDestinationContext);
const open = store.useState("open");
const positioner = store.useState("positionerElement");
const point = React.useRef<{
    x: number;
    y: number;
    origin?: { x: number; y: number };
  } | null>(null);
const inheritedAnchor = React.useRef<{
    virtual: ReferenceType;
    fallback: Element | null;
  } | null>(null);
const isEnabled = useStableCallback(() => enabled);

const allowsPoint = useStableCallback(() => {
    const input = store.context.openEvent as
      | (Event & Partial<PointerEvent["nativeEvent"]>)
      | undefined;
    return !input || (input.pointerType !== "touch" &&
      (input.type?.startsWith("pointer") || Number.isFinite(input.pageX)));
  });`,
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
          if (anchor && cursor && !cursor.origin) {
            cursor.origin = { x: anchor.x, y: anchor.y };
          }
          const openType = store.context.openEvent?.type;
          const followsPointer = openType === "pointerenter" || openType === "pointermove";
          const offsetX = anchor && cursor?.origin && !followsPointer ? anchor.x - cursor.origin.x : 0;
          const offsetY = anchor && cursor?.origin && !followsPointer ? anchor.y - cursor.origin.y : 0;
          const x = cursor ? cursor.x + offsetX : anchor?.x ?? 0;
          const y = cursor ? cursor.y + offsetY : anchor?.y ?? 0;
          receive(
            axis === "y" ? (anchor?.x ?? 0) : x,
            axis === "x" ? (anchor?.y ?? 0) : y,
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
    const anchor = store.select("anchor");
    const host = store.select("anchorElement");
    // Remember the virtual anchor present when this hook attaches. A later
    // replacement belongs to its writer, even if it yields the same geometry.
    if (!isEnabled() || !host || !anchor || anchor === host || "nodeType" in anchor ||
        typeof anchor.getBoundingClientRect !== "function" ||
        (anchor.contextElement && anchor.contextElement !== host)) {
      return undefined;
    }
    const inherited: NonNullable<typeof inheritedAnchor.current> = { virtual: anchor, fallback: null };
    inheritedAnchor.current = inherited;
    return () => {
      const current = store.select("anchor");
      if (current === inherited.virtual || (inherited.fallback && current === inherited.fallback)) {
        store.set("anchorOverride", null);
      }
      inheritedAnchor.current = null;
    };
  }, [isEnabled, store]);

React.useLayoutEffect(() => {
    if (!enabled) {
      point.current = null;
      const inherited = inheritedAnchor.current;
      if (inherited && store.select("anchor") === inherited.virtual) {
        inherited.fallback = store.select("anchorElement");
        store.set("anchorOverride", inherited.fallback);
      }
      return undefined;
    }
    const clearOwnedAnchor = () => {
      if (store.select("anchor") === reference) {
        store.set("anchorOverride", null);
      }
    };
    function onOpenChange({ open }: { open: boolean }) {
      if (open && !allowsPoint()) {
        point.current = null;
        clearOwnedAnchor();
      }
    }
    if (point.current) {
      store.set("anchorOverride", reference as unknown as ReferenceType);
    }
    store.context.events.on("openChange", onOpenChange);
    return () => {
      store.context.events.off("openChange", onOpenChange);
      clearOwnedAnchor();
    };
  }, [allowsPoint, enabled, reference, store]);

const onPointerMove = useStableCallback((event: PointerEvent) => {
    const { pageX, pageY, pointerType } = event.nativeEvent;
    if (
      pointerType !== "touch" &&
      Number.isFinite(pageX) &&
      Number.isFinite(pageY) &&
      (!store.select("open") || allowsPoint())
    ) {
      point.current = { x: pageX, y: pageY };
      if (store.select("anchor") !== reference) {
        store.set("anchorOverride", reference as unknown as ReferenceType);
      }
    }
  });

// Unpositioning a closed popup clears the store's anchor. Restore the last
// cursor sample when an open prop reopens it without a new trigger event.
React.useLayoutEffect(() => {
    if (enabled && open && point.current && allowsPoint()) {
      store.set("anchorOverride", reference as unknown as ReferenceType);
    }
  }, [allowsPoint, enabled, open, reference, store]);

React.useEffect(() => {
    if (!enabled || !destination || !positioner) return undefined;
    if (open && Platform.OS !== "android") return undefined;
    let paused = false;
    return destination.subscribePointerMove(({ pageX, pageY, pointerType }, scope) => {
      if (!point.current || store.select("open") !== open ||
          store.select("positionerElement") !== positioner || !allowsPoint() ||
          (pointerType !== "mouse" && pointerType !== "pen") ||
          !Number.isFinite(pageX) || !Number.isFinite(pageY)) {
        return;
      }
      if (open) {
        const anchor = store.select("anchorElement");
        if (!scope.locallyRouted || scope.prevented || !scope.target ||
            !nativePortalContains(scope.host, positioner) ||
            store.select("anchor") !== reference) return;
        if (nativePortalContains(positioner, scope.target)) {
          paused = true;
          return;
        }
        if (paused && !nativePortalContains(anchor, scope.target)) return;
        paused = false;
      }
      if (point.current.x !== pageX || point.current.y !== pageY) {
        point.current = { x: pageX, y: pageY };
      }
    });
  }, [allowsPoint, destination, enabled, open, positioner, reference, store]);`,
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

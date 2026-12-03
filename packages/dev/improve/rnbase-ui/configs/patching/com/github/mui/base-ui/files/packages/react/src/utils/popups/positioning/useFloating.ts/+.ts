import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.replace(
        "import from @base-ui/utils/useIsoLayoutEffect",
        `import { useStableCallback } from "@base-ui/utils/useStableCallback";

import { useNativeAnchoredLayout } from "../../../internals/useNativeAnchoredLayout.native";

import type {
  UseAnchorPositioningParameters,
  UseAnchorPositioningSharedParameters,
} from "../../../internals/useAnchorPositioning.native";`,
      );
      module.remove(
        'import { useFloating as usePosition } from "@floating-ui/react-dom" ;',
        'import type { VirtualElement } from "@floating-ui/react-dom" ;',
        "import from @floating-ui/utils/dom",
      );
      module.replace(
        "import from ../types",
        `import type {
  PopupInteractionStore,
  ReferenceType,
  UseFloatingOptions,
  UseFloatingReturn,
} from "../types";`,
      );
      module.signature(
        "export function useBaseUIFloating",
        `export function useBaseUIFloating(
  options: UseFloatingOptions & {
    rootStore: PopupInteractionStore;
    layout?:
      | (UseAnchorPositioningSharedParameters & Pick<UseAnchorPositioningParameters, "transformOrigin">)
      | undefined;
  },
): UseFloatingReturn & {
  rootStore: PopupInteractionStore;
  measured: ReturnType<typeof useNativeAnchoredLayout>;
} `,
      );
      {
        const body = module.body("export function useBaseUIFloating");
        body.replace(
          "const { rootStore",
          'const { rootStore: store, placement = "bottom", layout = {} } = options;',
        );
        body.replace(
          "const positionerElement",
          `const domReference = store.useState("anchorElement");

const positioner = store.useState("positionerElement");

const defaultPopupId = store.useState("defaultPopupId");

const tree = store.useState("popupTree");`,
        );
        body.remove("const anchorElement");
        body.replace(
          "const defaultPopupId",
          `const [referenceOverride, setReference] = React.useState<ReferenceType | null>(null);

const [floatingOverride, setFloating] = React.useState<HTMLElement | null>(null);

const reference = referenceOverride ?? options.elements?.reference ?? anchor;

const floating = floatingOverride ?? options.elements?.floating ?? positioner;

const [placementSide, placementAlign] = placement.split("-");

const measured = useNativeAnchoredLayout({
    ...layout,
    anchor: layout.anchor ?? reference,
    side: layout.side ?? (placementSide as "top" | "bottom" | "left" | "right"),
    align: layout.align ?? (placementAlign as "start" | "end" | undefined) ?? "center",
    active: options.open ?? open,
  });

const { ref, update } = measured;

const referenceRef = React.useRef(reference);`,
        );
        body.remove("const [ positionerAnchor");
        body.replace(
          "const domReferenceRef",
          "const domReferenceRef = React.useRef(domReference);",
        );
        body.replace(
          "const tree",
          `React.useLayoutEffect(() => {
    referenceRef.current = reference;
    domReferenceRef.current = domReference;
    ref.current = floating;
    if (floating != null) {
      update();
    }
  }, [domReference, floating, ref, reference, update]);`,
        );
        body.remove("const storeElements", "const position", "const setPositionReference");
        body.replace(
          "const refs",
          `const refs = React.useMemo(
    () => ({
      reference: referenceRef,
      floating: ref,
      domReference: domReferenceRef,
      setReference,
      setFloating,
      setPositionReference: setReference,
    }),
    [ref],
  );`,
        );
        body.replace(
          "const elements",
          `const elements = React.useMemo(
    () => ({ reference, floating, domReference }),
    [reference, floating, domReference],
  );`,
        );
        body.before(
          "const context",
          `const position = {
    x: (measured.style?.left as number | undefined) ?? 0,
    y: (measured.style?.top as number | undefined) ?? 0,
    placement:
      measured.align === "center"
        ? measured.physicalSide
        : \`\${measured.physicalSide}-\${measured.align}\`,
    strategy: "absolute",
    middlewareData: {},
    isPositioned: measured.style != null,
    floatingStyles: measured.style ?? { position: "absolute", left: 0, top: 0, opacity: 0 },
    update,
  } as const;`,
        );
        body.replace(
          "const context",
          `const context = {
    ...position,
    refs,
    elements,
    rootStore: store,
    open,
    defaultPopupId,
  };`,
        );
        body.replace(
          "useIsoLayoutEffect ( ( ) => { if",
          `const publish = useStableCallback(() => {
    store.context.positioning = context;
    const node = tree?.getNode(store.select("popupNodeId"));
    if (node) {
      node.context = context;
    }
  });

React.useLayoutEffect(publish);`,
        );
        body.remove("useIsoLayoutEffect ( ( ) => { store");
        body.replace(
          "return",
          "return { ...position, refs, elements, context, rootStore: store, measured };",
        );
      }
    });
  },
});

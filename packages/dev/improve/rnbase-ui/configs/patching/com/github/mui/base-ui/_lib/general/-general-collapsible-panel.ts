import { definePatch, requireNode } from "#patch";

import { createCollectionsEdits } from "#collections";
export default definePatch({
  native: (root, file) => {
    const { edits, one, remove, importFrom } = createCollectionsEdits(root, file);
    const accordion = file.startsWith("accordion/");
    const cssVars = accordion ? "AccordionPanelCssVars" : "CollapsiblePanelCssVars";
    const rootContextPath = accordion
      ? "../../collapsible/root/CollapsibleRootContext"
      : "../root/CollapsibleRootContext";
    const exitPath = rootContextPath.replace(
      "CollapsibleRootContext",
      "useNativeCollapsibleTransition.native",
    );
    const contextImport = importFrom(rootContextPath);
    edits.push(
      contextImport.replace(
        `${contextImport.text()}\nimport { useNativePanelExit } from "${exitPath}";`,
      ),
    );
    const componentFields = one("const { $$$FIELDS } = componentProps;");
    edits.push(
      componentFields.replace(
        componentFields.text().replace("...elementProps", "onExit, ...elementProps"),
      ),
    );
    const contextFields = one("const { $$$FIELDS } = useCollapsibleRootContext();");
    edits.push(
      contextFields.replace(
        contextFields.text().replace("transitionStatus,", "transitionStatus, retainExit,"),
      ),
    );
    edits.push(importFrom(`./${cssVars}`).replace(""));
    remove("const resolvedStyle = resolveStyle(style, $STATE);");
    edits.push(importFrom("../../utils/resolveStyle").replace(""));
    const cssPair = root.findAll({ rule: { kind: "pair" } }).find(
      (node) =>
        node.field("key")?.text() === "style" &&
        requireNode(node.field("value"), "value").find({
          rule: { pattern: `${cssVars}.$VAR` },
        }) !== null,
    );
    if (!cssPair) {
      throw new Error(`Native collection patch drift in ${file}: panel style property missing`);
    }
    if (accordion) {
      const comma = cssPair.next();
      edits.push({
        startPos: cssPair.range().start.index,
        endPos: comma?.is(",") ? comma.range().end.index : cssPair.range().end.index,
        insertedText: "",
      });
    } else {
      edits.push(requireNode(cssPair.parent(), "parent").replace("undefined"));
    }
    edits.push(one("resolvedStyle ? { style: resolvedStyle } : undefined").replace("undefined"));
    edits.push(
      one("shouldPreventOpenAnimation ? { style: { animationName: 'none' } } : undefined").replace(
        "undefined",
      ),
    );
    const renderProps = one("{ ...componentProps, style: undefined }");
    edits.push(renderProps.replace("componentProps"));
    const visibleExit = one("const element = useRenderElement($$$ARGS);");
    const elementStart = visibleExit.range().start.index;
    edits.push({
      startPos: elementStart,
      endPos: elementStart,
      insertedText:
        "const panelHost = React.useRef<HTMLElement>(null);\n" +
        'const exitVisible = onExit !== undefined && panelTransitionStatus === "ending";\n' +
        "useNativePanelExit(onExit, exitVisible, retainExit, panelHost);\n",
    });
    const elementParams = requireNode(
      visibleExit
        .find({ rule: { pattern: "useRenderElement($TAG, $CONFIG, $PARAMS)" } })
        ?.getMatch("PARAMS"),
      "panel render parameters",
    );
    const ref = elementParams.children().find((node) => node.text() === "ref");
    edits.push(
      requireNode(ref, "panel render ref").replace("ref: onExit ? [ref, panelHost] : ref"),
    );
    const panelProps = requireNode(
      visibleExit
        .findAll({ rule: { kind: "pair" } })
        .find((node) => node.field("key")?.text() === "props" && node.field("value")?.is("array")),
      "panel render props",
    );
    const rawProps = requireNode(panelProps.field("value"), "panel render props list")
      .children()
      .find((node) => node.text() === "props");
    edits.push(
      requireNode(rawProps, "native panel host props").replace(
        'exitVisible ? { ...props, hidden: false, pointerEvents: "none" } : props',
      ),
    );
    const interfaceName = `${accordion ? "Accordion" : "Collapsible"}PanelProps`;
    const declaration = requireNode(
      root
        .findAll({ rule: { kind: "interface_declaration" } })
        .find((node) => node.field("name")?.text() === interfaceName),
      interfaceName,
    );
    const fields = requireNode(declaration.field("body"), `${interfaceName} body`);
    const pos = fields.range().start.index + 1;
    edits.push({
      startPos: pos,
      endPos: pos,
      insertedText: `
  /** Run an exit animation and call complete when it finishes. Return cleanup to stop an interrupted exit. */
  onExit?: ((complete: () => void) => void | (() => void)) | undefined;
`,
    });
    return root.commitEdits(edits);
  },
});
